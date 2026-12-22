import type { Graph } from './graph.ts';

/**
 * Un plus court chemin de `source` à chacune des cibles, par un seul parcours
 * en largeur. Le chemin comprend ses deux extrémités. Il vaut `null` si la
 * cible est dans une autre composante connexe.
 */
export function shortestPaths(
  graph: Graph,
  source: number,
  targets: readonly number[],
): (number[] | null)[] {
  const previous = new Int32Array(graph.vertexCount).fill(-1);
  const queue = new Int32Array(graph.vertexCount);
  const missing = new Set(targets);
  let head = 0;
  let tail = 0;

  previous[source] = source;
  queue[tail++] = source;
  missing.delete(source);
  while (head < tail && missing.size > 0) {
    const u = queue[head++];
    for (const v of graph.neighborsOf(u)) {
      if (previous[v] !== -1) continue;
      previous[v] = u;
      queue[tail++] = v;
      missing.delete(v);
    }
  }

  return targets.map((target) => {
    if (previous[target] === -1) return null;
    const path = [target];
    while (path[0] !== source) path.unshift(previous[path[0]]);
    return path;
  });
}
