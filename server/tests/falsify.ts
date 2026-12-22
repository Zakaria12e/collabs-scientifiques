import { createRandom, randomInteger } from '../src/evaluation/random.ts';
import type { Graph } from '../src/graph/graph.ts';
import { CollaborationHistory } from '../src/graph/history.ts';

/**
 * Recopie l'historique en remplaçant les lignes `start` à `end - 1` par de
 * fausses collaborations autour des auteurs donnés.
 */
export function falsifyRows(
  history: CollaborationHistory,
  start: number,
  end: number,
  authors: number[],
): CollaborationHistory {
  const firstAuthors = history.columns.firstAuthors.slice();
  const secondAuthors = history.columns.secondAuthors.slice();
  const articles = history.columns.articles.slice();
  const random = createRandom(start);
  for (let row = start; row < end; row++) {
    firstAuthors[row] = authors[row % authors.length];
    secondAuthors[row] = randomInteger(random, history.authorCount);
    articles[row] = 1 + randomInteger(random, 20);
  }
  const columns = { ...history.columns, firstAuthors, secondAuthors, articles };
  return new CollaborationHistory(history.authorCount, columns);
}

/** L'auteur le plus connecté, un auteur de degré 1 et un auteur de degré 10. */
export function contrastingAuthors(graph: Graph): number[] {
  const authors = [...Array(graph.vertexCount).keys()];
  const hub = authors.reduce((best, u) => (graph.degree(u) > graph.degree(best) ? u : best));
  return [hub, authors.find((u) => graph.degree(u) === 1)!, authors.find((u) => graph.degree(u) === 10)!];
}
