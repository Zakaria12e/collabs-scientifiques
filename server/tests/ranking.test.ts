import { describe, expect, it } from 'vitest';
import { createRandom } from '../src/evaluation/random.ts';
import { candidateCount, placementOf, tieBreaker, topPredictions } from '../src/predictors/ranking.ts';

describe('classement des candidats', () => {
  it('coïncide avec un tri complet', () => {
    const random = createRandom(4);
    const scores = Float64Array.from({ length: 5_000 }, random);
    const expected = [...scores.keys()].sort((a, b) => scores[b] - scores[a]).slice(0, 10);
    const top = topPredictions(scores, 3, 10);
    expect(top.map(({ author }) => author)).toEqual(expected);
    expect(top[0].score).toBe(scores[expected[0]]);
  });

  it('coïncide avec un tri complet quand presque tout est ex æquo', () => {
    const scores = Float64Array.from({ length: 1_000 }, (_, v) => 1 + (v % 3));
    const expected = [...scores.keys()]
      .sort((a, b) => scores[b] - scores[a] || tieBreaker(7, b) - tieBreaker(7, a))
      .slice(0, 10);
    expect(topPredictions(scores, 7, 10).map(({ author }) => author)).toEqual(expected);
  });

  it('écarte les non-candidats et les scores nuls', () => {
    const top = topPredictions(Float64Array.of(-Infinity, 0, 2, 0, 1), 0, 10);
    expect(top).toEqual([{ author: 2, score: 2 }, { author: 4, score: 1 }]);
  });

  it('traite comme égaux deux scores séparés par le bruit de calcul', () => {
    // Selon la paire, le départage choisit l'un ou l'autre : jamais toujours le plus « grand ».
    const winners = new Set(
      Array.from({ length: 50 }, (_, u) => topPredictions(Float64Array.of(0.3, 0.1 + 0.2), u, 1)[0].author),
    );
    expect(winners).toEqual(new Set([0, 1]));
  });

  it('donne la même chance à tous les ex æquo', () => {
    // 20 ex æquo pour 5 places, vus depuis 20 000 auteurs : 5 000 fois chacun en moyenne.
    const scores = new Float64Array(20).fill(1);
    const counts = new Array<number>(20).fill(0);
    for (let u = 0; u < 20_000; u++) {
      for (const { author } of topPredictions(scores, u, 5)) counts[author]++;
    }
    // Écart-type 61. On accepte 5 écarts-types.
    for (const count of counts) expect(Math.abs(count - 5_000)).toBeLessThan(306);
  });
});

describe('place d’un candidat', () => {
  // Beaucoup d'ex æquo, des scores nuls et des auteurs écartés.
  const scores = Float64Array.from({ length: 300 }, (_, v) => (v % 7 === 0 ? -Infinity : v % 5));

  it('donne le même rang aux ex æquo, et compte tous ceux qui ont ce score', () => {
    const ranking = topPredictions(scores, 8, scores.length);
    for (const { author, score } of ranking) {
      const better = ranking.filter((other) => other.score > score).length;
      const tiedCount = ranking.filter((other) => other.score === score).length;
      expect(placementOf(scores, author)).toEqual({ rank: better + 1, tiedCount });
    }
  });

  it('traite comme égaux deux scores séparés par le bruit de calcul', () => {
    expect(placementOf(Float64Array.of(0.3, 0.1 + 0.2, 0.2), 0)).toEqual({ rank: 1, tiedCount: 2 });
  });

  it('n’existe pas pour un score nul ou un auteur écarté', () => {
    expect(placementOf(scores, 5)).toBeNull();
    expect(placementOf(scores, 7)).toBeNull();
  });

  it('se compte parmi les auteurs qu’on peut proposer', () => {
    expect(candidateCount(scores)).toBe(300 - 43);
  });
});
