import { setImmediate } from 'node:timers/promises';
import { MIN_CORRECT } from '../evaluation/successCases.ts';
import type { Graph } from '../graph/graph.ts';
import type { CollaborationHistory } from '../graph/history.ts';
import type { Predictor } from '../predictors/index.ts';
import { countCorrect } from './reveal.ts';

/** « Au hasard » : un auteur ayant entre 8 et 30 collaborateurs en année T. */
const MIN_DEGREE = 8;
const MAX_DEGREE = 30;

/** Tire vraiment au hasard : le résultat change à chaque appel. */
export function pickRandom(graph: Graph): number {
  const authors: number[] = [];
  for (let u = 0; u < graph.vertexCount; u++) {
    const degree = graph.degree(u);
    if (degree >= MIN_DEGREE && degree <= MAX_DEGREE) authors.push(u);
  }
  return authors[Math.floor(Math.random() * authors.length)];
}

/**
 * « Un cas réussi » : un auteur dont au moins 3 prédictions sont justes.
 *
 * `cases` est la liste précalculée avec Adamic-Adar. Pour une autre méthode, on
 * y tire des auteurs au hasard et on vérifie chacun en direct. Ceux qui ne
 * conviennent pas sont retirés de la liste : au tirage suivant, on ne les
 * vérifie plus. Renvoie `null` quand la liste est vide.
 */
export async function pickSuccess(
  history: CollaborationHistory,
  year: number,
  predictor: Predictor,
  cases: number[],
): Promise<number | null> {
  while (cases.length > 0) {
    const position = Math.floor(Math.random() * cases.length);
    const author = cases[position];
    if (predictor.id === 'aa') return author;
    if (countCorrect(history, year, author, predictor) >= MIN_CORRECT) return author;
    cases[position] = cases[cases.length - 1];
    cases.pop();
    // Laisse le serveur répondre aux autres requêtes entre deux auteurs.
    await setImmediate();
  }
  return null;
}
