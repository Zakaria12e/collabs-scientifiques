import type { Pair } from '../graph/graph.ts';
import type { CollaborationHistory } from '../graph/history.ts';

/** Nombre d'années révélées après T. */
export const HORIZON = 2;

export interface FutureCollaborations {
  /** Paires qui ont publié ensemble en T+1 ou T+2, déjà reliées ou non. */
  activePairCount: number;
  /**
   * Celles qui n'avaient jamais publié ensemble jusqu'à T. Ce sont les seules à
   * prédire. Un des deux auteurs peut être encore absent en année T.
   */
  newPairs: Pair[];
}

/**
 * Ce qui s'est vraiment passé après T. Ce module sert à juger les prédictions :
 * aucune méthode de prédiction ne doit l'importer.
 */
export function futureCollaborations(
  history: CollaborationHistory,
  year: number,
): FutureCollaborations {
  const known = history.graphAtYear(year);
  const { firstAuthors, secondAuthors } = history.columns;
  const seen = new Set<number>();
  const newPairs: Pair[] = [];

  const end = history.rowCountUntil(year + HORIZON);
  for (let row = history.rowCountUntil(year); row < end; row++) {
    const a = Math.min(firstAuthors[row], secondAuthors[row]);
    const b = Math.max(firstAuthors[row], secondAuthors[row]);
    // Une paire active les deux années ne compte qu'une fois.
    const key = a * history.authorCount + b;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!known.hasEdge(a, b)) newPairs.push([a, b]);
  }
  return { activePairCount: seen.size, newPairs };
}
