import type { Graph, Pair } from '../graph/graph.ts';
import type { CollaborationHistory } from '../graph/history.ts';
import { futureCollaborations } from './future.ts';
import { createRandom, randomInteger, sample, type Random } from './random.ts';

/** Les années T où l'on se place. Leurs avenirs, T+1 et T+2, ne se recouvrent pas. */
export const EPOCHS = [2009, 2011, 2013, 2015, 2017] as const;
/** Nombre de prédictions faites pour chaque auteur. */
export const PREDICTION_COUNT = 10;
/** Un auteur testé a au moins 5 collaborateurs en année T. */
const MIN_DEGREE = 5;
const SEED = 1;

export interface SampleSizes {
  authors: number;
  /** Nouvelles paires pour l'AUC, et autant de paires non reliées. */
  pairs: number;
}

export const SAMPLE_SIZES: SampleSizes = { authors: 500, pairs: 500 };

/** Tout ce qu'il faut pour juger les méthodes en année T. */
export interface Epoch {
  year: number;
  graph: Graph;
  /** Auteurs testés, les mêmes pour toutes les méthodes. */
  authors: number[];
  /** newCollaborators[i] : les nouveaux collaborateurs de authors[i] en T+1 et T+2. */
  newCollaborators: ReadonlySet<number>[];
  /** Nouvelles paires tirées au hasard, pour l'AUC. */
  positivePairs: Pair[];
  /** Paires jamais reliées jusqu'à T+2, tirées au hasard. */
  negativePairs: Pair[];
  /** Nombre d'auteurs qui remplissent les conditions, avant le tirage. */
  eligibleAuthorCount: number;
  /** Nouvelles paires dont les deux auteurs étaient déjà présents en année T. */
  newPairCount: number;
  /** Parmi elles, celles qui avaient un voisin commun en année T. */
  newPairsWithCommonNeighbor: number;
}

export function prepareEpoch(
  history: CollaborationHistory,
  year: number,
  sizes: SampleSizes = SAMPLE_SIZES,
): Epoch {
  const graph = history.graphAtYear(year);
  const { newPairs } = futureCollaborations(history, year);
  const predictable = predictablePairs(graph, newPairs);
  const collaboratorsOf = groupByAuthor(predictable);
  const eligible = [...collaboratorsOf.keys()]
    .filter((u) => graph.degree(u) >= MIN_DEGREE)
    .sort((a, b) => a - b);

  const random = createRandom(SEED * 10_000 + year);
  const authors = sample(eligible, sizes.authors, random);
  return {
    year,
    graph,
    authors,
    newCollaborators: authors.map((u) => collaboratorsOf.get(u)!),
    positivePairs: sample(predictable, sizes.pairs, random),
    negativePairs: randomUnlinkedPairs(graph, newPairs, sizes.pairs, random),
    eligibleAuthorCount: eligible.length,
    newPairCount: predictable.length,
    newPairsWithCommonNeighbor: predictable.filter(
      ([u, v]) => graph.commonNeighbors(u, v).length > 0,
    ).length,
  };
}

/** Un auteur encore absent en année T n'est pas un candidat : on ne peut pas le prédire. */
export function predictablePairs(graph: Graph, newPairs: readonly Pair[]): Pair[] {
  return newPairs.filter(([u, v]) => graph.isPresent(u) && graph.isPresent(v));
}

/** Pour chaque auteur, ceux avec qui il forme une paire. */
export function groupByAuthor(pairs: readonly Pair[]): Map<number, Set<number>> {
  const groups = new Map<number, Set<number>>();
  for (const [u, v] of pairs) {
    addTo(groups, u, v);
    addTo(groups, v, u);
  }
  return groups;
}

/** Paires distinctes d'auteurs présents, reliées ni en année T, ni dans `newPairs`. */
function randomUnlinkedPairs(
  graph: Graph,
  newPairs: readonly Pair[],
  count: number,
  random: Random,
): Pair[] {
  const present: number[] = [];
  for (let u = 0; u < graph.vertexCount; u++) if (graph.isPresent(u)) present.push(u);

  const key = (u: number, v: number) => Math.min(u, v) * graph.vertexCount + Math.max(u, v);
  const excluded = new Set(newPairs.map(([u, v]) => key(u, v)));
  const pairs: Pair[] = [];
  while (pairs.length < count) {
    const u = present[randomInteger(random, present.length)];
    const v = present[randomInteger(random, present.length)];
    if (u === v || graph.hasEdge(u, v) || excluded.has(key(u, v))) continue;
    excluded.add(key(u, v));
    pairs.push([u, v]);
  }
  return pairs;
}

function addTo(map: Map<number, Set<number>>, key: number, value: number): void {
  const values = map.get(key);
  if (values) values.add(value);
  else map.set(key, new Set([value]));
}
