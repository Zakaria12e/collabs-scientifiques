import type { Reveal, RevealedCollaboration, RevealStatus } from '../apiTypes.ts';
import { HORIZON } from '../evaluation/future.ts';
import type { CollaborationHistory } from '../graph/history.ts';
import type { Predictor } from '../predictors/index.ts';
import { candidateCount, placementOf, topPredictions } from '../predictors/ranking.ts';
import { PREDICTIONS_PER_RESEARCHER } from './profile.ts';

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

  const collaborations = [...arrivals].map(([id, arrival]): RevealedCollaboration => {
    const placement = placementOf(scores, id);
    const status: RevealStatus = !graph.isPresent(id)
      ? 'newcomer'
      : predicted.has(id)
        ? 'predicted'
        : placement === null
          ? 'unscored'
          : 'missed';
    return {
      id,
      year: arrival.year,
      articles: arrival.articles,
      status,
      rank: placement?.rank ?? null,
      tiedCount: placement?.tiedCount ?? null,
      commonNeighbors: graph.commonNeighbors(u, id).map((w) => ({ id: w, degree: graph.degree(w) })),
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
