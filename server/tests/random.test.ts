import { describe, expect, it } from 'vitest';
import { createRandom, randomInteger, sample } from '../src/evaluation/random.ts';

describe('tirages aléatoires', () => {
  it('redonne la même suite pour la même graine', () => {
    const a = createRandom(7);
    const b = createRandom(7);
    const c = createRandom(8);
    const first = Array.from({ length: 50 }, () => a());
    expect(Array.from({ length: 50 }, () => b())).toEqual(first);
    expect(Array.from({ length: 50 }, () => c())).not.toEqual(first);
  });

  it('tire uniformément', () => {
    const random = createRandom(1);
    const counts = new Array<number>(10).fill(0);
    for (let i = 0; i < 100_000; i++) counts[randomInteger(random, 10)]++;
    // Écart-type attendu : 95 par case. On accepte 5 écarts-types.
    for (const count of counts) expect(Math.abs(count - 10_000)).toBeLessThan(475);
  });

  it('donne à chaque élément la même chance, sans remise', () => {
    const random = createRandom(2);
    const counts = new Array<number>(5).fill(0);
    for (let i = 0; i < 20_000; i++) {
      const drawn = sample([0, 1, 2, 3, 4], 2, random);
      expect(new Set(drawn).size).toBe(2);
      for (const item of drawn) counts[item]++;
    }
    // 2 chances sur 5, soit 8 000 en moyenne ; écart-type 69.
    for (const count of counts) expect(Math.abs(count - 8_000)).toBeLessThan(345);
  });

  it('refuse de tirer plus d’éléments qu’il n’y en a', () => {
    expect(() => sample([1, 2], 3, createRandom(1))).toThrow(/Impossible/);
  });
});
