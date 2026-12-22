import { Graph, type Edge } from '../src/graph/graph.ts';

/** Le petit graphe à 5 sommets de la section 5 du cahier des charges. */
const edges: Edge[] = [[1, 2], [1, 3], [2, 3], [2, 4], [3, 4], [4, 5]];

export const toyGraph = Graph.fromEdges([1, 2, 3, 4, 5], edges);

/** Indice du sommet qui porte cet identifiant. */
export function at(graph: Graph, id: number): number {
  const index = graph.indexOf(id);
  if (index === undefined) throw new Error(`Sommet ${id} absent du graphe.`);
  return index;
}
