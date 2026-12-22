import { describe, expect, it } from 'vitest';
import { areaUnderCurve, precisionAt, summarize, TopPairs } from '../src/evaluation/metrics.ts';
import { createRandom, randomInteger } from '../src/evaluation/random.ts';

describe('AUC', () => {
  it('vaut 1, 0 ou 0,5 dans les cas extrêmes', () => {
    expect(areaUnderCurve([3, 4], [1, 2])).toBe(1);
    expect(areaUnderCurve([1, 2], [3, 4])).toBe(0);
    expect(areaUnderCurve([5, 5, 5], [5, 5])).toBe(0.5);
  });

  it('compte un ex æquo pour 1/2', () => {
    // 3 bat 2 et 1 ; 1 perd contre 2 et égale 1 : (1 + 1 + 0 + 0,5) / 4.
    expect(areaUnderCurve([3, 1], [2, 1])).toBe(0.625);
  });

  it('coïncide avec la définition, paire par paire', () => {
    const random = createRandom(3);
    // Peu de valeurs différentes, donc beaucoup d'ex æquo.
    const positives = Array.from({ length: 300 }, () => randomInteger(random, 12) + 2);
    const negatives = Array.from({ length: 200 }, () => randomInteger(random, 12));
    let wins = 0;
    for (const p of positives) {
      for (const q of negatives) wins += p > q ? 1 : p === q ? 0.5 : 0;
    }
    expect(areaUnderCurve(positives, negatives)).toBeCloseTo(wins / (300 * 200), 12);
  });

  it('ignore le bruit de calcul entre deux scores égaux', () => {
    expect(0.1 + 0.2 === 0.3).toBe(false);
    expect(areaUnderCurve([0.1 + 0.2], [0.3])).toBe(0.5);
  });

  it('refuse une liste vide', () => {
    expect(() => areaUnderCurve([], [1])).toThrow(/au moins une paire/);
  });
});

describe('classement des meilleures paires', () => {
  it('coïncide avec un tri complet', () => {
    const random = createRandom(4);
    const scores = Array.from({ length: 5_000 }, () => random());
    const top = new TopPairs(50, createRandom(5));
    scores.forEach((score, v) => top.offer(0, v, score));

    const expected = scores.map((score, v) => ({ score, v })).sort((a, b) => b.score - a.score);
    expect(top.ranking().map(([, v]) => v)).toEqual(expected.slice(0, 50).map(({ v }) => v));
  });

  it('donne la même chance à tous les ex æquo, quel que soit leur ordre', () => {
    // 1 paire en tête, puis 10 ex æquo pour 2 places : chacun entre 1 fois sur 5.
    const rounds = 10_000;
    const counts = new Array<number>(11).fill(0);
    const random = createRandom(6);
    for (let round = 0; round < rounds; round++) {
      const top = new TopPairs(3, random);
      for (let v = 0; v < 11; v++) top.offer(0, v, v === 4 ? 2 : 1);
      const ranking = top.ranking();
      expect(ranking[0]).toEqual([0, 4]);
      for (const [, v] of ranking) counts[v]++;
    }
    expect(counts[4]).toBe(rounds);
    // 2 000 en moyenne ; écart-type 40. On accepte 5 écarts-types.
    counts.forEach((count, v) => {
      if (v !== 4) expect(Math.abs(count - 2_000)).toBeLessThan(200);
    });
  });

  it('est reproductible avec la même graine', () => {
    const rank = (seed: number) => {
      const top = new TopPairs(10, createRandom(seed));
      for (let v = 0; v < 500; v++) top.offer(0, v, v % 3);
      return top.ranking();
    };
    expect(rank(1)).toEqual(rank(1));
    expect(rank(1)).not.toEqual(rank(2));
  });
});

describe('précision@k', () => {
  const ranking = [[0, 1], [0, 2], [0, 3], [0, 4]] as const;
  const isHiddenLink = (_u: number, v: number) => v === 1 || v === 4;

  it('compte les liens cachés parmi les k premières paires', () => {
    expect(precisionAt(1, ranking, isHiddenLink)).toBe(1);
    expect(precisionAt(2, ranking, isHiddenLink)).toBe(0.5);
    expect(precisionAt(4, ranking, isHiddenLink)).toBe(0.5);
  });

  it('refuse un classement trop court', () => {
    expect(() => precisionAt(5, ranking, isHiddenLink)).toThrow(/impossible/);
  });
});

describe('moyenne et écart-type', () => {
  it('utilise n - 1 au dénominateur', () => {
    const { mean, standardDeviation } = summarize([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(mean).toBe(5);
    expect(standardDeviation).toBeCloseTo(Math.sqrt(32 / 7), 12);
  });

  it("donne un écart-type nul pour une seule valeur", () => {
    expect(summarize([0.9])).toEqual({ mean: 0.9, standardDeviation: 0 });
  });
});
