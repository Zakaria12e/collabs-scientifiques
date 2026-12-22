import { toyGraph } from '@engine/graph/toyGraph';
import { largestEigenvalue } from '@engine/graph/spectral';
import { adamicAdarWeight } from '@engine/predictors/adamicAdar';
import { predictors } from '@engine/predictors/index';
import { attenuation, extendWalks, MAX_LENGTH, startWalks } from '@engine/predictors/katz';
import { ITERATIONS, stepWalker } from '@engine/predictors/personalizedPageRank';
import { resourceAllocationWeight } from '@engine/predictors/resourceAllocation';
import type { MethodId } from '@/api/types';
import { decimal, number, set } from './latex';
import { listWalks } from './walks';

/**
 * Le calcul d'un score, étape par étape, sur le petit graphe.
 *
 * Chaque nombre vient du moteur : ce sont les mêmes fonctions que celles qui
 * calculent les prédictions sur les 235 868 auteurs. Ici, on ne fait que les
 * appeler une par une et raconter ce qu'elles rendent.
 */

export type Pair = readonly [number, number];
type Edge = readonly [number, number];

/** Ce qui s'allume dans le graphe pendant une étape. */
export interface Focus {
  vertices: number[];
  edges: Edge[];
  /** Un petit texte à côté d'un sommet, comme son degré. */
  notes: Record<number, string>;
  /** Une probabilité par sommet, dessinée en jauge. */
  gauges: Record<number, number> | null;
  /** Des marches entre les deux sommets. */
  walks: number[][];
}

export interface Step {
  /** Les morceaux de la formule générale à éclairer. */
  terms: string[];
  /** La ligne que cette étape ajoute au calcul, en LaTeX. */
  row: { label: string; value: string };
  /** Les symboles sont entre dollars. */
  sentence: string;
  focus: Focus;
}

const nothing: Focus = { vertices: [], edges: [], notes: {}, gauges: null, walks: [] };
const vertices = [1, 2, 3, 4, 5];
const neighbors = (u: number) => [...toyGraph.neighborsOf(u)];
const star = (u: number): Edge[] => neighbors(u).map((w) => [u, w]);

/** Les paires qu'on peut choisir : deux sommets non reliés, le plus petit d'abord. */
export const pairs: readonly Pair[] = vertices.flatMap((u) =>
  vertices.filter((v) => u < v && !toyGraph.hasEdge(u, v)).map((v): Pair => [u, v]),
);

export function scoreOf(method: MethodId, [u, v]: Pair): number {
  return predictors.find(({ id }) => id === method)!.scoreFrom(toyGraph, u)[v];
}

export function stepsFor(method: MethodId, pair: Pair): Step[] {
  return builders[method](pair, scoreOf(method, pair));
}

const builders: Record<MethodId, (pair: Pair, score: number) => Step[]> = {
  cn: (pair, score) => {
    const common = toyGraph.commonNeighbors(...pair);
    return [
      ...bothNeighborhoods(pair),
      {
        terms: ['meet'],
        row: { label: `\\Gamma(${pair[0]})\\cap\\Gamma(${pair[1]})`, value: set(common) },
        sentence:
          common.length === 0
            ? "Aucun sommet n'est dans les deux groupes."
            : `${enumerate(common)} ${common.length > 1 ? 'sont' : 'est'} dans les deux groupes.`,
        focus: through(pair, common),
      },
      lastStep(pair, score, ['meet'], '', common.length === 0 ? NEVER_PROPOSED : `Le score est leur nombre : ${score}.`, through(pair, common)),
    ];
  },

  jaccard: (pair, score) => {
    const [u, v] = pair;
    const common = toyGraph.commonNeighbors(u, v);
    const union = [...new Set([...neighbors(u), ...neighbors(v)])].sort((a, b) => a - b);
    return [
      ...bothNeighborhoods(pair).map((step) => ({ ...step, terms: ['numerator', 'denominator'] })),
      {
        terms: ['numerator'],
        row: { label: `\\left|\\Gamma(${u})\\cap\\Gamma(${v})\\right|`, value: String(common.length) },
        sentence:
          common.length === 0 ? 'Aucun voisin commun : le numérateur est nul.' : `En haut, les voisins communs : ${enumerate(common)}.`,
        focus: through(pair, common),
      },
      {
        terms: ['denominator'],
        row: { label: `\\left|\\Gamma(${u})\\cup\\Gamma(${v})\\right|`, value: String(union.length) },
        sentence: `En bas, tous les voisins des deux : ${enumerate(union)}.`,
        focus: { ...nothing, vertices: union, edges: [...star(u), ...star(v)] },
      },
      lastStep(pair, score, ['numerator', 'denominator'], `\\frac{${common.length}}{${union.length}}`, common.length === 0 ? NEVER_PROPOSED : `${common.length} voisin${common.length > 1 ? 's' : ''} sur ${union.length} : c'est le score.`, through(pair, common)),
    ];
  },

  aa: (pair, score) => weightedSum(pair, score, adamicAdarWeight, (degree) => [`\\ln ${degree}`, `ln ${degree}`]),
  ra: (pair, score) => weightedSum(pair, score, resourceAllocationWeight, (degree) => [String(degree), String(degree)]),

  pa: (pair, score) => {
    const degreeStep = (u: number, term: string): Step => ({
      terms: [term],
      row: { label: `k(${u})`, value: String(toyGraph.degree(u)) },
      sentence: `${u} a ${plural(toyGraph.degree(u), 'collaborateur')}.`,
      focus: { ...nothing, vertices: neighbors(u), edges: star(u), notes: degreeNote(u) },
    });
    const [u, v] = pair;
    return [
      degreeStep(u, 'left'),
      degreeStep(v, 'right'),
      lastStep(pair, score, ['product'], `${toyGraph.degree(u)}\\times ${toyGraph.degree(v)}`, `Seuls les deux degrés comptent. Ce qu'il y a entre ${u} et ${v} n'intervient pas.`, { ...nothing, notes: { ...degreeNote(u), ...degreeNote(v) } }),
    ];
  },

  katz: (pair, score) => {
    const [u, v] = pair;
    const beta = attenuation(toyGraph);
    const steps: Step[] = [
      {
        terms: ['beta'],
        row: { label: `\\beta=\\dfrac{0{,}5}{\\lambda_1}=\\dfrac{0{,}5}{${decimal(largestEigenvalue(toyGraph), 5)}}`, value: decimal(beta, 5) },
        sentence: '$\\beta$ règle le poids de chaque pas. $\\lambda_1$ est la plus grande valeur propre du graphe entier.',
        focus: { ...nothing, vertices, edges: [...toyGraphEdges] },
      },
    ];

    // Le même calcul que `katz.scoreFrom`, avec un poids de 1 pour lire le nombre de marches.
    let counts = startWalks(toyGraph, u);
    let rest = { count: 0, total: 0 };
    for (let length = 1; length <= MAX_LENGTH; length++) {
      counts = extendWalks(toyGraph, counts, 1);
      const count = counts[v];
      const weight = beta ** length;
      if (length > LAST_LISTED_LENGTH) rest = { count: rest.count + count, total: rest.total + count * weight };
      if (length < 2 || length > LAST_LISTED_LENGTH) continue;
      const walks = listWalks(toyGraph, u, v, length);
      const opening = length === 2 ? `Longueur 1 : aucune, ${u} et ${v} ne sont pas reliés. ` : '';
      steps.push({
        terms: ['beta', 'count'],
        row: { label: `${count}\\times\\beta^{${length}}=${count}\\times ${decimal(weight, 5)}`, value: number(count * weight) },
        sentence: `${opening}Longueur ${length} : ${
          count === 0 ? 'aucune marche non plus.' : `${plural(count, 'marche')}, de poids $\\beta^{${length}}=${decimal(weight, 5)}$${count > 1 ? ' chacune' : ''}.`
        }`,
        focus: { ...nothing, walks },
      });
    }
    return [
      ...steps,
      {
        terms: ['beta', 'count'],
        row: { label: `\\ell=${LAST_LISTED_LENGTH + 1},\\ldots,${MAX_LENGTH}`, value: number(rest.total) },
        sentence: `Longueurs ${LAST_LISTED_LENGTH + 1} à ${MAX_LENGTH} : ${plural(rest.count, 'marche')}, mais leur poids est si faible qu'elles n'ajoutent que ${text(rest.total)}.`,
        focus: { ...nothing, edges: [...toyGraphEdges] },
      },
      lastStep(pair, score, ['sum'], '', `Le score additionne toutes ces marches.${toyGraph.commonNeighbors(u, v).length === 0 ? ' Sans voisin commun, il n’est pas nul pour autant.' : ''}`, nothing),
    ];
  },

  ppr: (pair, score) => {
    const [u, v] = pair;
    // Les mêmes pas que `randomWalkFrom`. On recopie chaque répartition, car le moteur réutilise ses tableaux.
    const distributions = [startWalks(toyGraph, u)];
    for (let step = 1; step <= ITERATIONS; step++) {
      const next = new Float64Array(toyGraph.vertexCount);
      stepWalker(toyGraph, u, distributions[step - 1], next);
      distributions.push(next);
    }
    const gaugesAt = (step: number) => Object.fromEntries(vertices.map((w) => [w, distributions[step][w]]));
    const sentences: Record<number, string> = {
      0: `Le marcheur part de ${u} : il y est à coup sûr.`,
      1: `Premier pas : 0,15 revient en ${u}, et 0,85 se partage entre ${enumerate(neighbors(u))}.`,
      2: `Deuxième pas : chaque sommet partage à son tour 0,85 de sa valeur, et ${u} récupère 0,15.`,
      3: 'Troisième pas : la même règle, encore. La probabilité se répand dans le graphe.',
      [ITERATIONS]: `Après ${ITERATIONS} pas, la répartition ne change presque plus.`,
    };
    const walked = [0, 1, 2, 3, ITERATIONS].map((step): Step => ({
      terms: ['left'],
      row: { label: `\\pi_${u}(${v})\\ \\text{après ${step} pas}`, value: number(distributions[step][v]) },
      sentence: sentences[step],
      focus: { ...nothing, gauges: gaugesAt(step) },
    }));
    const forward = distributions[ITERATIONS][v];
    const [ku, kv] = [toyGraph.degree(u), toyGraph.degree(v)];
    return [
      ...walked,
      {
        terms: ['right'],
        row: { label: `\\pi_${v}(${u})=\\pi_${u}(${v})\\cdot\\dfrac{k(${u})}{k(${v})}`, value: number((forward * ku) / kv) },
        sentence: `Dans l’autre sens, inutile de recommencer : le graphe est non orienté, donc il suffit de multiplier par ${ku}/${kv}, le rapport des degrés.`,
        focus: { ...nothing, edges: [...star(u), ...star(v)], notes: { ...degreeNote(u), ...degreeNote(v) } },
      },
      lastStep(pair, score, ['sum'], '', 'Le score additionne les deux sens.', { ...nothing, gauges: gaugesAt(ITERATIONS) }),
    ];
  },
};

/** Dernière longueur dont on montre les marches une par une : ensuite, elles sont trop nombreuses. */
const LAST_LISTED_LENGTH = 4;
const NEVER_PROPOSED = 'Le score est nul : cette méthode ne proposera pas cette paire.';

const toyGraphEdges: readonly Edge[] = vertices.flatMap((u) => star(u).filter(([a, b]) => a < b));

function bothNeighborhoods([u, v]: Pair): Step[] {
  return [
    [u, 'left'] as const,
    [v, 'right'] as const,
  ].map(([vertex, term]) => ({
    terms: [term],
    row: { label: `\\Gamma(${vertex})`, value: set(neighbors(vertex)) },
    sentence: `${neighbors(vertex).length > 1 ? 'Les collaborateurs' : 'Le seul collaborateur'} de ${vertex} : ${enumerate(neighbors(vertex))}.`,
    focus: { ...nothing, vertices: neighbors(vertex), edges: star(vertex) },
  }));
}

/** Adamic-Adar et allocation de ressources : un terme par voisin commun, puis la somme. */
function weightedSum(
  pair: Pair,
  score: number,
  weight: (degree: number) => number,
  denominator: (degree: number) => [latex: string, text: string],
): Step[] {
  const common = toyGraph.commonNeighbors(...pair);
  const label = `\\Gamma(${pair[0]})\\cap\\Gamma(${pair[1]})`;
  if (common.length === 0) {
    return [
      { terms: ['index'], row: { label, value: set(common) }, sentence: "Aucun voisin commun : la somme n'a aucun terme.", focus: nothing },
      lastStep(pair, score, ['sum'], '', `Une somme vide vaut 0. ${NEVER_PROPOSED}`, nothing),
    ];
  }
  const degrees = common.map((w) => toyGraph.degree(w));
  const fractions = degrees.map((degree) => `\\frac{1}{${denominator(degree)[0]}}`);
  const isUniform = common.length > 1 && new Set(degrees).size === 1;
  return [
    {
      terms: ['index'],
      row: { label, value: set(common) },
      sentence: `On passe par chaque voisin commun : ${enumerate(common)}.`,
      focus: through(pair, common),
    },
    ...common.map((w, i): Step => ({
      terms: ['term'],
      row: { label: `w=${w}:\\ \\dfrac{1}{${denominator(degrees[i])[0]}}`, value: number(weight(degrees[i])) },
      sentence: `${w} a ${plural(degrees[i], 'collaborateur')} : il compte pour 1 / ${denominator(degrees[i])[1]}, soit ${text(weight(degrees[i]))}.`,
      focus: { ...nothing, vertices: [w], edges: star(w), notes: degreeNote(w) },
    })),
    lastStep(
      pair,
      score,
      ['sum'],
      isUniform ? `\\frac{${common.length}}{${denominator(degrees[0])[0]}}` : fractions.join('+'),
      common.length > 1 ? 'On additionne les termes exacts, et on arrondit seulement à la fin.' : "Il n'y a qu'un terme : c'est le score.",
      through(pair, common),
    ),
  ];
}

function lastStep([u, v]: Pair, score: number, terms: string[], expression: string, sentence: string, focus: Focus): Step {
  return { terms, row: { label: `s(${u},${v})${expression && `=${expression}`}`, value: number(score) }, sentence, focus };
}

/** Les deux arêtes qui relient la paire par chacun de ces sommets. */
function through([u, v]: Pair, middles: readonly number[]): Focus {
  return { ...nothing, vertices: [...middles], edges: middles.flatMap((w): Edge[] => [[u, w], [w, v]]) };
}

const degreeNote = (u: number) => ({ [u]: `k = ${toyGraph.degree(u)}` });
const text = (value: number, digits = 4) => value.toFixed(digits).replace('.', ',');
const plural = (value: number, noun: string) => `${value} ${noun}${value > 1 ? 's' : ''}`;
const enumerate = (ids: readonly number[]) =>
  ids.length < 2 ? ids.join('') : `${ids.slice(0, -1).join(', ')} et ${ids[ids.length - 1]}`;
