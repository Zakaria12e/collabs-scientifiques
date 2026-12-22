import type { Graph } from '../graph/graph.ts';

/**
 * Calcule Σ poids(k(w)), pour w dans Γ(u) ∩ Γ(v), vers tous les auteurs v.
 *
 * On part de u, on passe par chacun de ses voisins w, et w donne son poids à
 * tous ses propres voisins v. Seuls les voisins des voisins de u sont visités :
 * tous les autres gardent un score nul.
 */
export function sumOverCommonNeighbors(
  graph: Graph,
  u: number,
  weight: (degree: number) => number,
): Float64Array {
  const scores = new Float64Array(graph.vertexCount);
  for (const w of graph.neighborsOf(u)) {
    const degree = graph.degree(w);
    // De degré 1, w n'a que u pour voisin : il ne mène à personne.
    if (degree < 2) continue;
    const contribution = weight(degree);
    for (const v of graph.neighborsOf(w)) scores[v] += contribution;
  }
  return scores;
}
