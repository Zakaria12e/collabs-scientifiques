import { describe, expect, it } from 'vitest';
import {
  areaUnderCurve,
  averageEstimates,
  estimateMean,
  estimateShare,
  playDuels,
} from '../src/evaluation/metrics.ts';
import { createRandom, randomInteger } from '../src/evaluation/random.ts';

const auc = (positives: number[], negatives: number[]) => areaUnderCurve(playDuels(positives, negatives)).value;

describe('AUC', () => {
  it('vaut 1, 0 ou 0,5 dans les cas extrêmes', () => {
    expect(auc([3, 4], [1, 2])).toBe(1);
    expect(auc([1, 2], [3, 4])).toBe(0);
    expect(auc([5, 5, 5], [5, 5])).toBe(0.5);
  });

  it('compte un ex æquo pour 1/2', () => {
    // 3 bat 2 et 1 ; 1 perd contre 2 et égale 1 : (1 + 1 + 0 + 0,5) / 4.
    expect(auc([3, 1], [2, 1])).toBe(0.625);
  });

  it('coïncide avec la définition, duel par duel', () => {
    const random = createRandom(3);
    // Peu de valeurs différentes, donc beaucoup d'ex æquo.
    const positives = Array.from({ length: 300 }, () => randomInteger(random, 12) + 2);
    const negatives = Array.from({ length: 200 }, () => randomInteger(random, 12));
    let wins = 0;
    for (const p of positives) {
      for (const q of negatives) wins += p > q ? 1 : p === q ? 0.5 : 0;
    }
    expect(auc(positives, negatives)).toBeCloseTo(wins / (300 * 200), 12);
  });

  it('ignore le bruit de calcul entre deux scores égaux', () => {
    expect(0.1 + 0.2 === 0.3).toBe(false);
    expect(auc([0.1 + 0.2], [0.3])).toBe(0.5);
  });

  it('refuse une liste vide', () => {
    expect(() => playDuels([], [1])).toThrow(/au moins une nouvelle paire/);
  });
});

describe('part de réussites', () => {
  it("suit la formule d'Agresti-Coull", () => {
    const { value, margin } = estimateShare(Array.from({ length: 500 }, (_, i) => i < 100));
    expect(value).toBe(0.2);
    expect(margin).toBeCloseTo(1.96 * Math.sqrt(((102 / 504) * (402 / 504)) / 504), 12);
  });

  it('garde une marge même sans aucune réussite', () => {
    const { value, margin } = estimateShare(new Array(500).fill(false));
    expect(value).toBe(0);
    expect(margin).toBeGreaterThan(0);
  });
});

/** Une marge à 95 % doit contenir la vraie valeur 19 fois sur 20. */
describe('marges à 95 %', () => {
  const rounds = 4_000;
  // Fréquence attendue 0,95 ; écart-type 0,0034. On accepte aussi le léger biais des formules.
  const expectCoverage = (covered: number) => {
    expect(covered / rounds).toBeGreaterThan(0.93);
    expect(covered / rounds).toBeLessThan(0.975);
  };

  it.each([0.02, 0.2])('pour une part de réussites de %d', (truth) => {
    const random = createRandom(21);
    let covered = 0;
    for (let round = 0; round < rounds; round++) {
      const { value, margin } = estimateShare(Array.from({ length: 500 }, () => random() < truth));
      if (Math.abs(value - truth) <= margin) covered++;
    }
    expectCoverage(covered);
  });

  it("pour l'AUC", () => {
    // Positifs uniformes sur [0,3 ; 1,3], négatifs sur [0 ; 1] : l'AUC vaut 1 - 0,7² / 2.
    const random = createRandom(22);
    let covered = 0;
    for (let round = 0; round < rounds; round++) {
      const positives = Array.from({ length: 60 }, () => 0.3 + random());
      const negatives = Array.from({ length: 60 }, () => random());
      const { value, margin } = areaUnderCurve(playDuels(positives, negatives));
      if (Math.abs(value - (1 - 0.7 ** 2 / 2)) <= margin) covered++;
    }
    expectCoverage(covered);
  });
});

describe('moyennes', () => {
  it('utilisent n - 1 au dénominateur de la variance', () => {
    const { value, margin } = estimateMean([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(value).toBe(5);
    expect(margin).toBeCloseTo(1.96 * Math.sqrt(32 / 7 / 8), 12);
  });

  it('réduisent la marge quand on combine des époques', () => {
    const average = averageEstimates([{ value: 0.1, margin: 0.03 }, { value: 0.3, margin: 0.04 }]);
    expect(average.value).toBeCloseTo(0.2, 12);
    expect(average.margin).toBeCloseTo(0.025, 12);
  });
});
