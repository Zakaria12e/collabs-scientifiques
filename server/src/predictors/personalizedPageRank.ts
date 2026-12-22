import type { Graph } from '../graph/graph.ts';
import type { Predictor } from './predictor.ts';

/** Probabilité de revenir au départ à chaque pas. */
const RETURN_PROBABILITY = 0.15;
const CONTINUE_PROBABILITY = 1 - RETURN_PROBABILITY;

/**
 * Chaque itération multiplie l'erreur par 0,85 au plus : après t itérations,
 * elle est inférieure à 2 · 0,85ᵗ. On choisit t pour que 0,85ᵗ ≤ 10⁻¹².
 *
 * Ce nombre est le même pour tous les sommets de départ. C'est nécessaire :
 * la relation k(u) · πᵤ(v) = k(v) · πᵥ(u), utilisée plus bas, est exacte après
 * t itérations des deux côtés, mais pas si l'un des calculs s'arrête plus tôt.
 */
const ITERATIONS = Math.ceil(Math.log(1e-12) / Math.log(CONTINUE_PROBABILITY));

/**
 * πᵤ : la probabilité de présence, sur chaque sommet, d'un marcheur parti de u.
 *
 * À chaque pas, le marcheur revient en u avec la probabilité 0,15. Sinon, il
 * passe sur un voisin choisi au hasard (itérations de puissance).
 */
export function randomWalkFrom(graph: Graph, u: number): Float64Array {
  const n = graph.vertexCount;
  let probability = new Float64Array(n);
  let next = new Float64Array(n);
  probability[u] = 1;
  // Sans voisin, le marcheur ne quitte jamais u.
  if (graph.degree(u) === 0) return probability;

  for (let iteration = 0; iteration < ITERATIONS; iteration++) {
    next.fill(0);
    next[u] = RETURN_PROBABILITY;
    for (let w = 0; w < n; w++) {
      if (probability[w] === 0) continue;
      const list = graph.neighbors[w];
      const share = (CONTINUE_PROBABILITY * probability[w]) / list.length;
      // Boucle la plus exécutée du projet : avec un indice, elle est nettement
      // plus rapide qu'avec for...of.
      for (let i = 0; i < list.length; i++) next[list[i]] += share;
    }
    // Les deux tableaux échangent leurs rôles, ce qui évite d'en créer un par tour.
    [probability, next] = [next, probability];
  }
  return probability;
}

/**
 * PageRank personnalisé : s(u, v) = πᵤ(v) + πᵥ(u).
 *
 * Le graphe est non orienté, donc k(u) · πᵤ(v) = k(v) · πᵥ(u). On en déduit
 * πᵥ(u) sans lancer de second calcul depuis v.
 */
export const personalizedPageRank: Predictor = {
  id: 'ppr',
  name: 'PageRank personnalisé',
  scoreFrom(graph, u) {
    const fromU = randomWalkFrom(graph, u);
    const scores = new Float64Array(graph.vertexCount);
    for (let v = 0; v < graph.vertexCount; v++) {
      // Un sommet inaccessible a un score nul. Cela écarte aussi le cas k(v) = 0.
      if (v === u || fromU[v] === 0) continue;
      const towardU = (fromU[v] * graph.degree(u)) / graph.degree(v);
      scores[v] = fromU[v] + towardU;
    }
    return scores;
  },
};
