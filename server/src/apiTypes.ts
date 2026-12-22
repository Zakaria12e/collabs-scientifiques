import type { Discoveries } from './evaluation/discoveries.ts';
import type { EpochResults, Results } from './evaluation/evaluate.ts';
import type { EvaluatedId } from './evaluation/methods.ts';
import type { GraphStatistics } from './graph/statistics.ts';
import type { MethodId } from './predictors/predictor.ts';

/**
 * La forme des réponses de l'API, partagée entre le serveur et le client. Ce
 * fichier ne contient que des types : il n'en reste rien dans le programme.
 */

export type { Discoveries, EpochResults, EvaluatedId, MethodId, Results };
export type { Estimate } from './evaluation/metrics.ts';

/** Le graphe à la fin de l'année T, en quelques chiffres. */
export interface NetworkResponse extends GraphStatistics {
  year: number;
  /** Les années qu'on peut choisir. */
  timeline: { firstYear: number; lastYear: number };
  largestEigenvalue: number;
}

/** Les résultats enregistrés par `npm run precompute`. */
export interface EvaluationResponse {
  /** Les 7 méthodes, puis la référence au hasard, qui n'a pas de notion. */
  methods: { id: EvaluatedId; name: string; notion: string | null }[];
  epochs: EpochResults[];
  /** Moyenne des époques. */
  average: Results;
  discoveries: Discoveries;
}

/** La fiche d'un chercheur, vue de l'année T : rien n'est postérieur à T. */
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
    shown: Collaborator[];
  };
  /** Liens entre les collaborateurs affichés. */
  edges: { source: number; target: number; firstYear: number }[];
  /** Nombre d'auteurs parmi lesquels la méthode choisit. */
  candidateCount: number;
  predictions: PredictionDetails[];
  /** Nouveaux collaborateurs par année, de la première publication à T. */
  history: { year: number; newCollaborators: number }[];
}

export interface Collaborator {
  id: number;
  articles: number;
  firstYear: number;
}

/** Un voisin commun, avec son nombre total de collaborateurs. */
export interface CommonNeighbor {
  id: number;
  degree: number;
}

export interface PredictionDetails {
  id: number;
  score: number;
  /** 1 + le nombre de candidats de meilleur score. Les ex æquo ont le même rang. */
  rank: number;
  /** Nombre de candidats qui ont exactement ce score, celui-ci compris. */
  tiedCount: number;
  /** Nombre total de ses collaborateurs. */
  degree: number;
  commonNeighbors: CommonNeighbor[];
  /** Distance dans le graphe, ou `null` s'il n'existe aucun chemin. */
  distance: number | null;
  /** Un plus court chemin, seulement s'il n'y a aucun voisin commun. */
  path: number[] | null;
}

/**
 * - `predicted` : elle faisait partie des 10 prédictions ;
 * - `missed` : la méthode l'avait classée, mais ne l'a pas proposée ;
 * - `unscored` : la méthode lui donnait un score nul, donc aucun rang ;
 * - `newcomer` : cet auteur n'avait encore rien publié en année T.
 */
export type RevealStatus = 'predicted' | 'missed' | 'unscored' | 'newcomer';

export interface RevealedCollaboration {
  id: number;
  /** Année du premier article ensemble. */
  year: number;
  articles: number;
  status: RevealStatus;
  /**
   * Le rang peut être de 10 ou moins pour une collaboration manquée : elle
   * était à égalité avec des prédictions, mais le tirage ne l'a pas retenue.
   */
  rank: number | null;
  tiedCount: number | null;
  /** Voisins communs en année T. */
  commonNeighbors: CommonNeighbor[];
}

/** Ce qui s'est vraiment passé en T+1 et T+2. */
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
  collaborations: RevealedCollaboration[];
}

/** Comment le chercheur a été choisi. Une recherche par numéro n'est pas comptée. */
export type TrialSource = 'random' | 'success';

/** Une révélation faite pendant la démo. */
export interface Trial {
  researcher: number;
  year: number;
  method: MethodId;
  source: TrialSource;
  correct: number;
  predictionCount: number;
  /** Date au format ISO. */
  createdAt: string;
}

export interface TrialTotals {
  count: number;
  correct: number;
  predictionCount: number;
}

/**
 * Deux compteurs séparés, sans total : les cas réussis sont choisis exprès,
 * les additionner avec les tirages au hasard n'aurait aucun sens.
 */
export interface TrialSummary {
  random: TrialTotals;
  success: TrialTotals;
  trials: Trial[];
}

export interface Pick {
  id: number;
  mode: TrialSource;
  year: number;
}

export interface ApiFailure {
  error: { code: string; message: string };
}
