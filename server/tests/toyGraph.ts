import type { Graph } from '../src/graph/graph.ts';

export { toyGraph } from '../src/graph/toyGraph.ts';

/** Matrice d'adjacence dense : réservée à la vérification sur le petit graphe. */
export function denseAdjacency(graph: Graph): number[][] {
  const n = graph.vertexCount;
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (graph.hasEdge(i, j) ? 1 : 0)),
  );
}
