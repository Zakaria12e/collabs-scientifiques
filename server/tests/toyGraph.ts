import { Graph } from '../src/graph/graph.ts';

/**
 * Le petit graphe à 5 sommets de la section 5 du cahier des charges.
 * Les sommets gardent leurs numéros, de 1 à 5. Le sommet 0 est absent.
 */
export const toyGraph = Graph.fromPairs(6, [1, 1, 2, 2, 3, 4], [2, 3, 3, 4, 4, 5]);

/** Matrice d'adjacence dense : réservée à la vérification sur le petit graphe. */
export function denseAdjacency(graph: Graph): number[][] {
  const n = graph.vertexCount;
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (graph.hasEdge(i, j) ? 1 : 0)),
  );
}
