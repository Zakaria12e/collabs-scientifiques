import type { CollaborationHistory } from '../graph/history.ts';
import { futureCollaborations } from './future.ts';
import { groupByAuthor, predictablePairs } from './protocol.ts';

/** « Un cas réussi » : au moins 3 prédictions justes parmi les 10. */
export const MIN_CORRECT = 3;

/** Un auteur qui pourrait être un cas réussi, avec ses vrais nouveaux collaborateurs. */
export interface Contender {
  author: number;
  newCollaborators: ReadonlySet<number>;
}

/**
 * Les seuls auteurs pour qui une méthode de voisinage peut avoir 3 bonnes
 * prédictions : ceux qui ont au moins 3 nouveaux collaborateurs avec un voisin
 * commun. Inutile de calculer les prédictions des autres.
 */
export function findContenders(history: CollaborationHistory, year: number): Contender[] {
  const graph = history.graphAtYear(year);
  const { newPairs } = futureCollaborations(history, year);
  const close = predictablePairs(graph, newPairs).filter(
    ([u, v]) => graph.commonNeighbors(u, v).length > 0,
  );
  return [...groupByAuthor(close)]
    .filter(([, newCollaborators]) => newCollaborators.size >= MIN_CORRECT)
    .map(([author, newCollaborators]) => ({ author, newCollaborators }))
    .sort((a, b) => a.author - b.author);
}

/** Parmi ces auteurs, ceux dont au moins 3 prédictions sont justes. */
export function keepSuccesses(
  contenders: readonly Contender[],
  predictions: readonly (readonly number[])[],
): number[] {
  return contenders
    .filter(
      ({ newCollaborators }, i) =>
        predictions[i].filter((v) => newCollaborators.has(v)).length >= MIN_CORRECT,
    )
    .map(({ author }) => author);
}
