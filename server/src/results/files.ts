import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { EpochResults, Results } from '../evaluation/evaluate.ts';

/** Ce que `npm run precompute` calcule une fois pour toutes. */
export interface StoredResults {
  /** λ₁ du graphe de chaque année de la frise. */
  eigenvalues: Record<number, number>;
  evaluation: {
    epochs: EpochResults[];
    average: Results;
    /** Durée totale du calcul, en secondes. */
    durationSeconds: number;
  };
}

const FOLDER = new URL('../../results/', import.meta.url);

export function writeResult<K extends keyof StoredResults>(name: K, value: StoredResults[K]): void {
  mkdirSync(FOLDER, { recursive: true });
  writeFileSync(new URL(`${name}.json`, FOLDER), JSON.stringify(value, null, 2));
}

export function readResult<K extends keyof StoredResults>(name: K): StoredResults[K] {
  const file = new URL(`${name}.json`, FOLDER);
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as StoredResults[K];
  } catch {
    throw new Error(`${fileURLToPath(file)} est absent ou illisible. Lancez : npm run precompute`);
  }
}
