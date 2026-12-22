import type { Graph } from '../graph/graph.ts';
import { keepCandidates } from './candidates.ts';
import type { Predictor } from './predictor.ts';

/** Probabilité de revenir au départ à chaque pas. */
export const RETURN_PROBABILITY = 0.15;
const CONTINUE_PROBABILITY = 1 - RETURN_PROBABILITY;
export const ITERATIONS = 25;

/**
 * Un pas du marcheur parti de u : lit `probability`, écrit dans `next`.
 *
 * Il revient en u avec la probabilité 0,15. Sinon, il passe sur un voisin
 * choisi au hasard : chaque sommet partage 0,85 de sa valeur entre ses voisins.
 */
export function stepWalker(graph: Graph, u: number, probability: Float64Array, next: Float64Array): void {
  const { offsets, targets } = graph;
  next.fill(0);
  next[u] = RETURN_PROBABILITY;
  for (let w = 0; w < probability.length; w++) {
    if (probability[w] === 0) continue;
    const share = (CONTINUE_PROBABILITY * probability[w]) / graph.degree(w);
    for (let i = offsets[w]; i < offsets[w + 1]; i++) next[targets[i]] += share;
  }
}

/**
 * πᵤ : la probabilité de présence, sur chaque auteur, d'un marcheur parti de u,
 * après 25 itérations de puissance.
 */
export function randomWalkFrom(graph: Graph, u: number): Float64Array {
  let probability = new Float64Array(graph.vertexCount);
  let next = new Float64Array(graph.vertexCount);
  probability[u] = 1;
  // Sans voisin, le marcheur ne quitte jamais u.
  if (!graph.isPresent(u)) return probability;

  for (let iteration = 0; iteration < ITERATIONS; iteration++) {
    stepWalker(graph, u, probability, next);
    // Les deux tableaux échangent leurs rôles, ce qui évite d'en créer un par tour.
    [probability, next] = [next, probability];
  }
  return probability;
}

/**
 * PageRank personnalisé : s(u, v) = πᵤ(v) + πᵥ(u).
 *
 * Le graphe est non orienté, donc k(u) · πᵤ(v) = k(v) · πᵥ(u). On en déduit
 * πᵥ(u) sans second calcul. L'égalité est exacte à chaque itération, à condition
 * de faire le même nombre d'itérations depuis u et depuis v.
 */
export const personalizedPageRank: Predictor = {
  id: 'ppr',
  name: 'PageRank personnalisé',
  notion: 'Marche aléatoire',
  scoreFrom(graph, u) {
    const fromU = randomWalkFrom(graph, u);
    const scores = new Float64Array(graph.vertexCount);
    for (let v = 0; v < scores.length; v++) {
      // Un auteur jamais atteint a un score nul. Cela écarte aussi le cas k(v) = 0.
      if (fromU[v] === 0) continue;
      const towardU = (fromU[v] * graph.degree(u)) / graph.degree(v);
      scores[v] = fromU[v] + towardU;
    }
    return keepCandidates(graph, u, scores);
  },
};
