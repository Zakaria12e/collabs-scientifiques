import { Graph, type Edge } from './graph.ts';

/**
 * Parcours en largeur depuis `source`.
 *
 * @returns la distance de `source` à chaque sommet, ou -1 s'il est inaccessible
 */
export function bfsDistances(graph: Graph, source: number): Int32Array {
  const distances = new Int32Array(graph.vertexCount).fill(-1);
  const queue = new Int32Array(graph.vertexCount);
  let head = 0;
  let tail = 0;

  distances[source] = 0;
  queue[tail++] = source;

  while (head < tail) {
    const u = queue[head++];
    for (const v of graph.neighbors[u]) {
      if (distances[v] !== -1) continue;
      distances[v] = distances[u] + 1;
      queue[tail++] = v;
    }
  }
  return distances;
}

/** Les composantes connexes, chacune donnée par la liste de ses sommets. */
export function connectedComponents(graph: Graph): number[][] {
  const visited = new Uint8Array(graph.vertexCount);
  const components: number[][] = [];

  for (let start = 0; start < graph.vertexCount; start++) {
    if (visited[start]) continue;

    // La liste sert à la fois de file du parcours en largeur et de résultat.
    const component = [start];
    visited[start] = 1;
    for (let head = 0; head < component.length; head++) {
      for (const v of graph.neighbors[component[head]]) {
        if (visited[v]) continue;
        visited[v] = 1;
        component.push(v);
      }
    }
    components.push(component);
  }
  return components;
}

/** Le sous-graphe formé par la plus grande composante connexe. */
export function largestComponent(graph: Graph): Graph {
  const components = connectedComponents(graph);
  if (components.length === 0) return graph;
  const largest = components.reduce((best, component) =>
    component.length > best.length ? component : best,
  );

  const vertexIds = largest.map((u) => graph.ids[u]);
  const edges: Edge[] = [];
  for (const u of largest) {
    // Les voisins de u sont dans la même composante, par définition.
    for (const v of graph.neighbors[u]) {
      if (u < v) edges.push([graph.ids[u], graph.ids[v]]);
    }
  }
  return Graph.fromEdges(vertexIds, edges);
}
