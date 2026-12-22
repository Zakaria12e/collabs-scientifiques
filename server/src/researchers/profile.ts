import type { Past } from '../graph/history.ts';
import { shortestPaths } from '../graph/paths.ts';
import type { MethodId, Predictor } from '../predictors/index.ts';
import { candidateCount, topPredictions } from '../predictors/ranking.ts';

/** Au-delà, on n'affiche que les collaborateurs les plus fréquents. */
export const MAX_SHOWN_COLLABORATORS = 60;
export const PREDICTIONS_PER_RESEARCHER = 10;

export interface Profile {
  id: number;
  year: number;
  method: MethodId;
  /** Année de sa première publication : le début de sa frise. */
  firstYear: number;
  collaborators: {
    total: number;
    hidden: number;
    /** Les plus fréquents d'abord. */
    shown: { id: number; articles: number; firstYear: number }[];
  };
  /** Liens entre les collaborateurs affichés. */
  edges: { source: number; target: number; firstYear: number }[];
  /** Nombre d'auteurs parmi lesquels la méthode choisit. */
  candidateCount: number;
  predictions: PredictionDetails[];
  /** Nouveaux collaborateurs par année, de la première publication à T. */
  history: { year: number; newCollaborators: number }[];
}

export interface PredictionDetails {
  rank: number;
  id: number;
  score: number;
  /** Avec leur nombre total de collaborateurs, qui sert à expliquer le score. */
  commonNeighbors: { id: number; degree: number }[];
  /** Distance dans le graphe, ou `null` s'il n'existe aucun chemin. */
  distance: number | null;
  /** Un plus court chemin, seulement s'il n'y a aucun voisin commun. */
  path: number[] | null;
}

/**
 * La fiche d'un chercheur, vue de l'année T.
 *
 * Cette fonction ne reçoit que le passé : elle ne peut rien révéler de la suite.
 */
export function buildProfile(past: Past, u: number, predictor: Predictor): Profile {
  const { year, graph } = past;
  const collaborations = past.collaborationsOf(u);
  const firstYear = collaborations[0].year;

  const byAuthor = new Map<number, { id: number; articles: number; firstYear: number }>();
  for (const { author, year: collaborationYear, articles } of collaborations) {
    const known = byAuthor.get(author);
    if (known) known.articles += articles;
    // Les collaborations arrivent par année croissante : la première est la plus ancienne.
    else byAuthor.set(author, { id: author, articles, firstYear: collaborationYear });
  }
  const collaborators = [...byAuthor.values()];
  const shown = [...collaborators]
    .sort((a, b) => b.articles - a.articles || a.firstYear - b.firstYear || a.id - b.id)
    .slice(0, MAX_SHOWN_COLLABORATORS);

  const scores = predictor.scoreFrom(graph, u);
  return {
    id: u,
    year,
    method: predictor.id,
    firstYear,
    collaborators: {
      total: collaborators.length,
      hidden: collaborators.length - shown.length,
      shown,
    },
    edges: edgesBetween(past, new Set(shown.map(({ id }) => id))),
    candidateCount: candidateCount(scores),
    predictions: describePredictions(past, u, scores),
    history: Array.from({ length: year - firstYear + 1 }, (_, i) => ({
      year: firstYear + i,
      newCollaborators: collaborators.filter((c) => c.firstYear === firstYear + i).length,
    })),
  };
}

function describePredictions({ graph }: Past, u: number, scores: Float64Array): PredictionDetails[] {
  const predictions = topPredictions(scores, u, PREDICTIONS_PER_RESEARCHER).map(
    ({ author, score }, i) => ({
      rank: i + 1,
      id: author,
      score,
      commonNeighbors: graph
        .commonNeighbors(u, author)
        .map((id) => ({ id, degree: graph.degree(id) })),
    }),
  );
  const distant = predictions.filter(({ commonNeighbors }) => commonNeighbors.length === 0);
  const paths = shortestPaths(graph, u, distant.map(({ id }) => id));
  return predictions.map((prediction) => {
    if (prediction.commonNeighbors.length > 0) return { ...prediction, distance: 2, path: null };
    const path = paths[distant.indexOf(prediction)];
    return { ...prediction, distance: path ? path.length - 1 : null, path };
  });
}

/** Les liens entre les auteurs du groupe, avec l'année de leur premier article. */
function edgesBetween(past: Past, group: ReadonlySet<number>): Profile['edges'] {
  const edges: Profile['edges'] = [];
  for (const source of group) {
    const seen = new Set<number>();
    for (const { author: target, year } of past.collaborationsOf(source)) {
      if (source > target || !group.has(target) || seen.has(target)) continue;
      seen.add(target);
      edges.push({ source, target, firstYear: year });
    }
  }
  return edges;
}
