import { describe, expect, it } from 'vitest';
import { averageEpochs, type EpochResults, type Results } from '../../server/src/evaluation/evaluate';
import { findDiscoveries } from '../../server/src/evaluation/discoveries';
import { evaluatedMethods, type EvaluatedId } from '../../server/src/evaluation/methods';
import type { EvaluationResponse } from '../src/api/types';
import { domainOf, hiddenTies, placeRows, tieGroups } from '../src/results/arrange';
import { describeDiscoveries } from '../src/results/discoveries';

/** Des résultats imaginaires : [succès@10, AUC] par méthode, et une même marge pour tout. */
function resultsWith(values: Record<EvaluatedId, [number, number]>, margin: number): Results {
  const methods = evaluatedMethods.map(({ id }) => ({
    id,
    success: { value: values[id][0], margin },
    precision: { value: values[id][0] / 8, margin: margin / 8 },
    auc: { value: values[id][1], margin },
  }));
  const compare = (measure: 'success' | 'auc') =>
    methods.flatMap((a, i) =>
      methods.slice(i + 1).map((b) => {
        const difference = { value: a[measure].value - b[measure].value, margin };
        return { first: a.id, second: b.id, difference, threshold: margin, separable: Math.abs(difference.value) > margin };
      }),
    );
  return { methods, comparisons: { success: compare('success'), auc: compare('auc') } };
}

const values: Record<EvaluatedId, [number, number]> = {
  cn: [0.18, 0.64], jaccard: [0.14, 0.64], aa: [0.19, 0.645], ra: [0.185, 0.645],
  pa: [0.01, 0.81], katz: [0.188, 0.9], ppr: [0.145, 0.905], random: [0.08, 0.64],
};

function evaluationWith(results: Results): EvaluationResponse {
  const epochs = [2015, 2017].map((year): EpochResults => ({
    ...results, year, authorCount: 500, eligibleAuthorCount: 9_000, pairCount: 500, newPairCount: 1_000, newPairsWithCommonNeighbor: 300,
  }));
  const average = averageEpochs(epochs);
  return {
    methods: evaluatedMethods.map(({ id, name }) => ({ id, name, notion: null })),
    epochs, average, discoveries: findDiscoveries(epochs, average),
  };
}

describe('groupes de méthodes à égalité', () => {
  const results = resultsWith(values, 0.015);

  it('réunissent celles que la marge ne départage pas, sans la référence', () => {
    expect(tieGroups(results, 'success')).toEqual([['aa', 'katz', 'ra', 'cn'], ['ppr', 'jaccard'], ['pa']]);
    expect(tieGroups(results, 'auc')).toEqual([['ppr', 'katz'], ['pa'], ['aa', 'ra', 'cn', 'jaccard']]);
    expect(hiddenTies(results, 'success')).toEqual([]);
  });

  it('font remonter l’attachement préférentiel quand on passe à l’AUC', () => {
    const position = (measure: 'success' | 'auc') => tieGroups(results, measure).flat().indexOf('pa');
    expect(position('success')).toBe(6);
    expect(position('auc')).toBe(2);
  });

  it('signalent une égalité à cheval sur deux groupes, au lieu de la cacher', () => {
    // A ≈ B et B ≈ C, mais A > C : B ne peut pas être dans les deux groupes.
    const chain = resultsWith({ ...values, aa: [0.2, 0.6], katz: [0.19, 0.6], ra: [0.18, 0.6], cn: [0.1, 0.6] }, 0.015);
    expect(tieGroups(chain, 'success').slice(0, 2)).toEqual([['aa', 'katz'], ['ra']]);
    expect(hiddenTies(chain, 'success')).toEqual([['katz', 'ra']]);
  });
});

describe('placement', () => {
  it('occupe toute la hauteur et sépare les groupes', () => {
    const { rows, brackets, rowHeight } = placeRows([['aa', 'katz'], ['pa']], 300);
    expect(rows.map(({ id }) => id)).toEqual(['aa', 'katz', 'pa']);
    expect(rows[1].y - rows[0].y).toBeCloseTo(rowHeight, 9);
    expect(rows[2].y - rows[1].y).toBeGreaterThan(rowHeight * 1.5);
    expect(rows[2].y + rowHeight / 2).toBeCloseTo(300, 9);
    // Une méthode seule n'est à égalité avec personne.
    expect(brackets.map(({ ids }) => ids)).toEqual([['aa', 'katz']]);
  });

  it('garde tous les points et toutes les marges dans l’axe', () => {
    const evaluation = evaluationWith(resultsWith(values, 0.015));
    const { min, max, ticks } = domainOf(evaluation, 'success');
    expect(min).toBe(0);
    expect(max).toBeGreaterThanOrEqual(0.205);
    expect(ticks.at(-1)).toBeCloseTo(max, 9);
  });
});

describe('découvertes', () => {
  it('ont chacune un chiffre, une phrase et des lignes à montrer', () => {
    const texts = describeDiscoveries(evaluationWith(resultsWith(values, 0.015)));
    expect(texts.map(({ key }) => key)).toEqual(['hard', 'auc', 'distant', 'compromise']);
    expect(texts[0].ids).toEqual(['aa', 'katz', 'ra', 'cn']);
    expect(texts[1].ids).toEqual(['pa']);
    expect(texts[2].figure).toMatch(/^70\s%$/);
    expect(texts[2].unit).toMatch(/^en moyenne, 70\s% en 2017$/);
    expect(texts[3].sentence).toContain('marches');
    expect(texts[2].ids).toEqual(['cn', 'jaccard', 'aa', 'ra']);
    expect(texts[3].ids).toEqual(['katz']);
  });

  it('disparaissent quand les résultats ne les prouvent pas', () => {
    // Avec une marge énorme, rien n'est départagé.
    const texts = describeDiscoveries(evaluationWith(resultsWith(values, 0.5)));
    expect(texts.map(({ key }) => key)).toEqual(['hard', 'distant']);
  });

  it('précisent toujours de quel hasard et de quels chercheurs on parle', () => {
    for (const { sentence, unit } of describeDiscoveries(evaluationWith(resultsWith(values, 0.015)))) {
      if (sentence.includes('hasard')) expect(sentence).toContain('hasard parmi les voisins des voisins');
      if (unit === 'succès@10') expect(sentence).toContain('parmi les chercheurs qui ont eu de nouvelles collaborations');
    }
  });
});
