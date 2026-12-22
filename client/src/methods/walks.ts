import type { Graph } from '@engine/graph/graph';

/**
 * Toutes les marches de longueur donnée entre deux sommets, une par une.
 *
 * Le moteur ne fait que les compter, avec (Aˡ)ᵤᵥ. Les dresser n'est possible
 * que sur un petit graphe : cela ne sert qu'à les montrer, et un test vérifie
 * qu'on en trouve bien le même nombre.
 */
export function listWalks(graph: Graph, from: number, to: number, length: number): number[][] {
  if (length === 0) return from === to ? [[from]] : [];
  return [...graph.neighborsOf(from)].flatMap((next) =>
    listWalks(graph, next, to, length - 1).map((rest) => [from, ...rest]),
  );
}

/** Une marche qui repasse par un sommet, si possible : c'est ce qui la distingue d'un chemin. */
export function typicalWalk(walks: readonly number[][]): number {
  return Math.max(0, walks.findIndex((walk) => new Set(walk).size < walk.length));
}
