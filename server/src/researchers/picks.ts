import { setImmediate } from 'node:timers/promises';
import { futureCollaborations } from '../evaluation/future.ts';
import { groupByAuthor, predictablePairs } from '../evaluation/protocol.ts';
import { MIN_CORRECT } from '../evaluation/successCases.ts';
import type { CollaborationHistory } from '../graph/history.ts';
import type { Predictor } from '../predictors/index.ts';
import { countCorrect } from './reveal.ts';

/** « Au hasard » : entre 8 et 30 collaborateurs en année T, pour un graphe lisible. */
const MIN_DEGREE = 8;
const MAX_DEGREE = 30;

export interface DrawPool {
  /** Tous les chercheurs ayant 8 à 30 collaborateurs en année T. */
  readableCount: number;
  /**
   * Parmi eux, ceux qui ont eu au moins une nouvelle collaboration en T+1 ou
   * T+2, avec un auteur déjà présent en T. Pour les autres, il n'y a rien à
   * prédire : c'est la même règle que dans l'évaluation.
   */
  authors: number[];
}

const pools = new WeakMap<CollaborationHistory, Map<number, DrawPool>>();

/**
 * Les chercheurs que « Au hasard » peut tirer.
 *
 * Ce choix connaît l'avenir, mais il ne sert qu'à désigner un chercheur : les
 * prédictions sont ensuite calculées sans savoir comment il a été choisi.
 */
export function drawPool(history: CollaborationHistory, year: number): DrawPool {
  const byYear = pools.get(history) ?? new Map<number, DrawPool>();
  pools.set(history, byYear);
  let pool = byYear.get(year);
  if (!pool) {
    const graph = history.graphAtYear(year);
    const { newPairs } = futureCollaborations(history, year);
    const hasNews = groupByAuthor(predictablePairs(graph, newPairs));
    const readable: number[] = [];
    for (let u = 0; u < graph.vertexCount; u++) {
      const degree = graph.degree(u);
      if (degree >= MIN_DEGREE && degree <= MAX_DEGREE) readable.push(u);
    }
    pool = { readableCount: readable.length, authors: readable.filter((u) => hasNews.has(u)) };
    byYear.set(year, pool);
  }
  return pool;
}

/** Tire vraiment au hasard : le résultat change à chaque appel. */
export function pickRandom(history: CollaborationHistory, year: number): number {
  const { authors } = drawPool(history, year);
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
