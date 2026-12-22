import type { Random } from './random.ts';
import type { Pair } from './split.ts';

/**
 * Arrondit un score à environ 7 chiffres significatifs avant de le comparer.
 *
 * Deux paires de même score exact peuvent différer sur le dernier bit, car
 * leurs sommes n'ont pas été faites dans le même ordre. Sans arrondi, ce bruit
 * de calcul départagerait des ex æquo à la place du hasard.
 */
export const comparableScore = Math.fround;

/**
 * AUC : la probabilité qu'un lien caché ait un meilleur score qu'une paire
 * négative, les deux étant tirés au hasard. 0,5 correspond au hasard, 1 à une
 * séparation parfaite.
 *
 * Un ex æquo compte pour 1/2 : c'est la valeur moyenne qu'on obtiendrait en le
 * départageant au hasard.
 */
export function areaUnderCurve(
  positiveScores: ArrayLike<number>,
  negativeScores: ArrayLike<number>,
): number {
  if (positiveScores.length === 0 || negativeScores.length === 0) {
    throw new Error("L'AUC demande au moins une paire positive et une paire négative.");
  }
  const positives = Float64Array.from(positiveScores, comparableScore).sort();
  const negatives = Float64Array.from(negativeScores, comparableScore).sort();

  let wins = 0;
  let below = 0; // négatifs de score strictement inférieur
  let notAbove = 0; // négatifs de score inférieur ou égal
  for (const score of positives) {
    while (below < negatives.length && negatives[below] < score) below++;
    while (notAbove < negatives.length && negatives[notAbove] <= score) notAbove++;
    wins += below + (notAbove - below) / 2;
  }
  return wins / (positives.length * negatives.length);
}

interface Candidate {
  pair: Pair;
  score: number;
  /** Tiré au hasard : départage les ex æquo. */
  priority: number;
}

/**
 * Garde les meilleures paires parmi des millions, sans toutes les stocker.
 *
 * Les ex æquo sont départagés au hasard. Avec le même générateur et le même
 * ordre de présentation, le classement est toujours le même.
 */
export class TopPairs {
  private readonly capacity: number;
  private readonly random: Random;
  private candidates: Candidate[] = [];
  /** Une paire de score inférieur ne peut plus entrer dans le classement. */
  private threshold = -Infinity;

  constructor(capacity: number, random: Random) {
    this.capacity = capacity;
    this.random = random;
  }

  offer(u: number, v: number, rawScore: number): void {
    const score = comparableScore(rawScore);
    if (score < this.threshold) return;
    this.candidates.push({ pair: [u, v], score, priority: this.random() });
    // On laisse la liste doubler avant de la trier : c'est rare, donc rapide.
    if (this.candidates.length >= 2 * this.capacity) this.trim();
  }

  /** Les meilleures paires, de la première à la dernière. */
  ranking(): Pair[] {
    this.trim();
    return this.candidates.map(({ pair }) => pair);
  }

  private trim(): void {
    this.candidates.sort((a, b) => b.score - a.score || b.priority - a.priority);
    if (this.candidates.length < this.capacity) return;
    this.candidates.length = this.capacity;
    this.threshold = this.candidates[this.capacity - 1].score;
  }
}

/** Précision@k : la part de liens cachés parmi les k premières paires. */
export function precisionAt(
  k: number,
  ranking: readonly Pair[],
  isHiddenLink: (u: number, v: number) => boolean,
): number {
  if (ranking.length < k) {
    throw new Error(`Précision@${k} impossible : le classement n'a que ${ranking.length} paires.`);
  }
  let found = 0;
  for (let i = 0; i < k; i++) {
    if (isHiddenLink(...ranking[i])) found++;
  }
  return found / k;
}

export interface Summary {
  mean: number;
  standardDeviation: number;
}

/** Moyenne et écart-type sur plusieurs tirages (estimateur sans biais, n - 1). */
export function summarize(values: readonly number[]): Summary {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  if (values.length < 2) return { mean, standardDeviation: 0 };
  const squares = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  return { mean, standardDeviation: Math.sqrt(squares / (values.length - 1)) };
}
