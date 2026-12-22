import type { EpochResults, Results } from '../evaluation/evaluate.ts';
import type { MethodId } from '../predictors/index.ts';

/** Ce que `npm run precompute` calcule une fois pour toutes. */
export interface StoredResults {
  /** λ₁ du graphe de chaque année de la frise. */
  eigenvalues: Record<string, number>;
  evaluation: {
    epochs: EpochResults[];
    average: Results;
    /** Durée totale du calcul, en secondes. */
    durationSeconds: number;
  };
  /** Pour chaque année, les auteurs ayant au moins 3 bonnes prédictions avec Adamic-Adar. */
  successCases: Record<string, number[]>;
}

export type ResultName = keyof StoredResults;

/** Une révélation faite pendant la démo. */
export interface Trial {
  researcher: number;
  year: number;
  method: MethodId;
  correct: number;
  predictionCount: number;
  /** Date au format ISO. */
  createdAt: string;
}

/** La même interface pour MongoDB et pour les fichiers JSON. */
export interface Storage {
  readonly kind: 'mongodb' | 'json';
  /** `null` si `npm run precompute` n'a pas encore été lancé. */
  readResult<K extends ResultName>(name: K): Promise<StoredResults[K] | null>;
  writeResult<K extends ResultName>(name: K, value: StoredResults[K]): Promise<void>;
  /** De la plus récente à la plus ancienne. */
  listTrials(): Promise<Trial[]>;
  addTrial(trial: Trial): Promise<void>;
  clearTrials(): Promise<void>;
  close(): Promise<void>;
}
