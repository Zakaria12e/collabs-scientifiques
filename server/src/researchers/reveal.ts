import { HORIZON } from '../evaluation/future.ts';
import type { CollaborationHistory } from '../graph/history.ts';
import type { MethodId, Predictor } from '../predictors/index.ts';
import { candidateCount, rankOf, topPredictions } from '../predictors/ranking.ts';
import { PREDICTIONS_PER_RESEARCHER } from './profile.ts';

/**
 * - `predicted` : elle faisait partie des 10 prédictions ;
 * - `missed` : la méthode l'avait classée, mais plus loin ;
 * - `unscored` : la méthode lui donnait un score nul, donc aucun rang ;
 * - `newcomer` : cet auteur n'avait encore rien publié en année T.
 */
export type RevealStatus = 'predicted' | 'missed' | 'unscored' | 'newcomer';

export interface Reveal {
  id: number;
  year: number;
  method: MethodId;
  /** Les années révélées, T+1 et T+2. */
  revealedYears: number[];
  candidateCount: number;
  /** « 3 sur 10 » : prédictions justes, sur le nombre de prédictions faites. */
  correct: number;
  predictionCount: number;
  /** Les vraies nouvelles collaborations, dans l'ordre où elles arrivent. */
  collaborations: {
    id: number;
    /** Année du premier article ensemble. */
    year: number;
    articles: number;
    status: RevealStatus;
    rank: number | null;
    /** Nombre de voisins communs en année T. */
    commonNeighborCount: number;
  }[];
}

/** Nombre de prédictions justes, sans le détail : plus rapide que `buildReveal`. */
export function countCorrect(
  history: CollaborationHistory,
  year: number,
  u: number,
  predictor: Predictor,
): number {
  const future = new Set(
    history.collaborationsBetween(u, year + 1, year + HORIZON).map(({ author }) => author),
  );
  // Une prédiction n'est jamais un ancien collaborateur : la retrouver suffit.
  return topPredictions(
    predictor.scoreFrom(history.graphAtYear(year), u),
    u,
    PREDICTIONS_PER_RESEARCHER,
  ).filter(({ author }) => future.has(author)).length;
}

/** Ce qui s'est vraiment passé en T+1 et T+2, comparé aux prédictions faites en T. */
export function buildReveal(
  history: CollaborationHistory,
  year: number,
  u: number,
  predictor: Predictor,
): Reveal {
  const graph = history.graphAtYear(year);
  const scores = predictor.scoreFrom(graph, u);
  const predicted = new Set(
    topPredictions(scores, u, PREDICTIONS_PER_RESEARCHER).map(({ author }) => author),
  );

  const arrivals = new Map<number, { year: number; articles: number }>();
  for (const collaboration of history.collaborationsBetween(u, year + 1, year + HORIZON)) {
    // Continuer une ancienne collaboration n'est pas une nouvelle collaboration.
    if (graph.hasEdge(u, collaboration.author)) continue;
    const known = arrivals.get(collaboration.author);
    if (known) known.articles += collaboration.articles;
    else arrivals.set(collaboration.author, { ...collaboration });
  }

  const collaborations = [...arrivals].map(([id, arrival]) => {
    const rank = rankOf(scores, u, id);
    const status: RevealStatus = !graph.isPresent(id)
      ? 'newcomer'
      : predicted.has(id)
        ? 'predicted'
        : rank === null
          ? 'unscored'
          : 'missed';
    return {
      id,
      year: arrival.year,
      articles: arrival.articles,
      status,
      rank,
      commonNeighborCount: graph.commonNeighbors(u, id).length,
    };
  });
  // Sans rang, une collaboration se place après toutes celles de la même année.
  const position = (rank: number | null) => rank ?? Number.MAX_SAFE_INTEGER;
  collaborations.sort(
    (a, b) => a.year - b.year || position(a.rank) - position(b.rank) || a.id - b.id,
  );

  return {
    id: u,
    year,
    method: predictor.id,
    revealedYears: Array.from({ length: HORIZON }, (_, i) => year + 1 + i),
    candidateCount: candidateCount(scores),
    correct: collaborations.filter(({ status }) => status === 'predicted').length,
    predictionCount: predicted.size,
    collaborations,
  };
}
