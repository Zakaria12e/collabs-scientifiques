import { comparableScore } from '../predictors/ranking.ts';

/** 95 % des valeurs d'une loi normale sont à moins de 1,96 écart-type de la moyenne. */
const Z_95 = 1.96;

/** Une mesure et sa marge d'erreur à 95 % : value ± margin. */
export interface Estimate {
  value: number;
  margin: number;
}

/** Moyenne d'un échantillon : ± 1,96 · s / √n. */
export function estimateMean(values: readonly number[]): Estimate {
  return { value: mean(values), margin: Z_95 * Math.sqrt(variance(values) / values.length) };
}

/**
 * Part de réussites parmi n essais.
 *
 * La marge est celle d'Agresti-Coull : on ajoute 2 réussites et 2 échecs avant
 * d'appliquer la formule habituelle. Sans cela, une méthode qui ne réussit
 * jamais aurait une marge nulle, comme si son résultat était certain.
 */
export function estimateShare(successes: readonly boolean[]): Estimate {
  const n = successes.length;
  const count = successes.filter(Boolean).length;
  const adjusted = (count + 2) / (n + 4);
  return { value: count / n, margin: Z_95 * Math.sqrt((adjusted * (1 - adjusted)) / (n + 4)) };
}

/** Moyenne de mesures indépendantes, une par époque. Leurs variances s'ajoutent. */
export function averageEstimates(estimates: readonly Estimate[]): Estimate {
  const squares = estimates.reduce((sum, { margin }) => sum + margin ** 2, 0);
  return {
    value: mean(estimates.map(({ value }) => value)),
    margin: Math.sqrt(squares) / estimates.length,
  };
}

/** Pour chaque paire, sa part de duels gagnés contre les paires de l'autre camp. */
export interface Duels {
  positives: number[];
  negatives: number[];
}

/**
 * Oppose chaque nouvelle paire à chaque paire non reliée. La paire de meilleur
 * score gagne le duel. Un ex æquo compte pour 1/2, la valeur moyenne qu'on
 * obtiendrait en le départageant au hasard.
 */
export function playDuels(
  positiveScores: readonly number[],
  negativeScores: readonly number[],
): Duels {
  if (positiveScores.length === 0 || negativeScores.length === 0) {
    throw new Error("L'AUC demande au moins une nouvelle paire et une paire non reliée.");
  }
  return {
    positives: shareOfWins(positiveScores, negativeScores),
    negatives: shareOfWins(negativeScores, positiveScores),
  };
}

/**
 * AUC : la probabilité qu'une nouvelle paire ait un meilleur score qu'une paire
 * non reliée. 0,5 correspond au hasard, 1 à une séparation parfaite.
 *
 * Marge de DeLong : l'incertitude vient des deux camps, tirés séparément.
 */
export function areaUnderCurve({ positives, negatives }: Duels): Estimate {
  return {
    value: mean(positives),
    margin:
      Z_95 *
      Math.sqrt(variance(positives) / positives.length + variance(negatives) / negatives.length),
  };
}

function shareOfWins(scores: readonly number[], opponents: readonly number[]): number[] {
  const sorted = Float64Array.from(opponents, comparableScore).sort();
  return scores.map((rawScore) => {
    const score = comparableScore(rawScore);
    const below = countUntil(sorted, (opponent) => opponent < score);
    const notAbove = countUntil(sorted, (opponent) => opponent <= score);
    return (below + notAbove) / 2 / sorted.length;
  });
}

/** Nombre d'éléments, au début d'un tableau trié, qui vérifient la condition. */
function countUntil(sorted: Float64Array, condition: (value: number) => boolean): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (condition(sorted[middle])) low = middle + 1;
    else high = middle;
  }
  return low;
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Variance estimée sans biais (n - 1 au dénominateur). */
function variance(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const center = mean(values);
  return values.reduce((sum, value) => sum + (value - center) ** 2, 0) / (values.length - 1);
}
