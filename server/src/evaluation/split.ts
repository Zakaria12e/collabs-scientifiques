import { Graph, type Edge } from '../graph/graph.ts';
import { createRandom, randomInteger, sample, type Random } from './random.ts';

/** Part des arêtes cachées à chaque découpage. */
const HIDDEN_SHARE = 0.1;

/** Une paire de sommets [u, v] avec u < v (indices). */
export type Pair = readonly [number, number];

/** Des liens cachés, et des paires non reliées auxquelles les comparer. */
export interface LinkSplit {
  /** Le graphe sans les liens cachés. Il garde tous ses sommets. */
  remaining: Graph;
  /** Les liens cachés : les paires positives. */
  hiddenLinks: Pair[];
  /** Négatifs faciles : paires non reliées tirées au hasard. */
  easyNegatives: Pair[];
  /** Négatifs difficiles : paires non reliées qui ont au moins un voisin commun. */
  hardNegatives: Pair[];
}

/**
 * Cache 10 % des arêtes de `graph`, puis tire autant de négatifs de chaque sorte.
 *
 * Une paire négative n'est pas reliée dans `graph`, donc avant le découpage :
 * un lien caché n'est jamais pris pour un négatif. Les voisins communs, eux,
 * sont comptés dans `remaining`, le seul graphe que voient les méthodes.
 */
export function hideLinks(graph: Graph, random: Random): LinkSplit {
  const links = [...graph.edges()];
  const hiddenLinks = sample(links, Math.round(HIDDEN_SHARE * links.length), random);
  const remaining = removeLinks(graph, hiddenLinks);
  return {
    remaining,
    hiddenLinks,
    easyNegatives: randomUnlinkedPairs(graph, hiddenLinks.length, random),
    hardNegatives: sample(unlinkedPairsAtDistanceTwo(remaining, graph), hiddenLinks.length, random),
  };
}

export interface EvaluationSplit {
  /** Découpage du graphe complet : `test.remaining` est le graphe observé. */
  test: LinkSplit;
  /** Découpage du graphe observé : sert uniquement au modèle appris. */
  training: LinkSplit;
}

/**
 * Le double découpage d'un tirage.
 *
 * L'apprentissage est construit à partir du graphe observé seul, sans accès au
 * graphe complet : aucun lien de test ne peut donc y entrer comme lien connu.
 * Un lien de test peut en revanche y être tiré comme négatif, puisque rien ne
 * le distingue d'une paire non reliée. C'est la situation réelle.
 */
export function createSplit(graph: Graph, seed: number): EvaluationSplit {
  const random = createRandom(seed);
  const test = hideLinks(graph, random);
  const training = hideLinks(test.remaining, random);
  return { test, training };
}

function removeLinks(graph: Graph, links: readonly Pair[]): Graph {
  const removed = new Set(links.map(([u, v]) => pairKey(graph, u, v)));
  const kept: Edge[] = [];
  for (const [u, v] of graph.edges()) {
    if (!removed.has(pairKey(graph, u, v))) kept.push([graph.ids[u], graph.ids[v]]);
  }
  // Mêmes sommets, donc mêmes indices, même pour ceux qui se retrouvent isolés.
  return Graph.fromEdges(graph.ids, kept);
}

/** Tire des paires distinctes, uniformément parmi toutes les paires non reliées. */
function randomUnlinkedPairs(graph: Graph, count: number, random: Random): Pair[] {
  const n = graph.vertexCount;
  const available = (n * (n - 1)) / 2 - graph.edgeCount;
  if (count > available) {
    throw new Error(`Impossible de tirer ${count} paires non reliées parmi ${available}.`);
  }

  const pairs = new Map<number, Pair>();
  while (pairs.size < count) {
    const a = randomInteger(random, n);
    const b = randomInteger(random, n);
    if (a === b || graph.hasEdge(a, b)) continue;
    const pair: Pair = a < b ? [a, b] : [b, a];
    pairs.set(pairKey(graph, ...pair), pair);
  }
  return [...pairs.values()];
}

/**
 * Toutes les paires qui ont un voisin commun dans `observed` et qui ne sont pas
 * reliées dans `reference`.
 *
 * On dresse la liste complète avant de tirer dedans. Tirer un voisin commun au
 * hasard, puis deux de ses voisins, favoriserait les paires qui en ont beaucoup.
 */
export function unlinkedPairsAtDistanceTwo(observed: Graph, reference: Graph): Pair[] {
  const pairs: Pair[] = [];
  // lastSource[v] = u si la paire (u, v) a déjà été rencontrée.
  const lastSource = new Int32Array(observed.vertexCount).fill(-1);
  for (let u = 0; u < observed.vertexCount; u++) {
    for (const w of observed.neighbors[u]) {
      for (const v of observed.neighbors[w]) {
        if (v <= u || lastSource[v] === u) continue;
        lastSource[v] = u;
        if (!reference.hasEdge(u, v)) pairs.push([u, v]);
      }
    }
  }
  return pairs;
}

/** Un nombre différent pour chaque paire u < v. */
function pairKey(graph: Graph, u: number, v: number): number {
  return u * graph.vertexCount + v;
}
