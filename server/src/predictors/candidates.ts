import type { Graph } from '../graph/graph.ts';

/**
 * Score de ceux qu'on ne peut pas proposer à u. Ce n'est pas 0, car 0 est un
 * vrai score : celui d'un candidat que rien ne rapproche de u.
 */
export const NOT_A_CANDIDATE = -Infinity;

/** Écarte u, ses voisins et les auteurs absents. Modifie `scores` et le renvoie. */
export function keepCandidates(graph: Graph, u: number, scores: Float64Array): Float64Array {
  for (let v = 0; v < scores.length; v++) {
    if (!graph.isPresent(v)) scores[v] = NOT_A_CANDIDATE;
  }
  for (const v of graph.neighborsOf(u)) scores[v] = NOT_A_CANDIDATE;
  scores[u] = NOT_A_CANDIDATE;
  return scores;
}
