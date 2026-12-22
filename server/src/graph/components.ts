import type { Graph } from './graph.ts';

/**
 * Taille de chaque composante connexe, par parcours en largeur.
 * Les auteurs absents du graphe ne comptent pas.
 */
export function componentSizes(graph: Graph): number[] {
  const visited = new Uint8Array(graph.vertexCount);
  const queue = new Int32Array(graph.vertexCount);
  const sizes: number[] = [];

  for (let start = 0; start < graph.vertexCount; start++) {
    if (visited[start] || !graph.isPresent(start)) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    while (head < tail) {
      for (const v of graph.neighborsOf(queue[head++])) {
        if (visited[v]) continue;
        visited[v] = 1;
        queue[tail++] = v;
      }
    }
    sizes.push(tail);
  }
  return sizes;
}
