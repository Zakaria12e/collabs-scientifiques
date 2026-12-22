import { findDiscoveries } from '../../server/src/evaluation/discoveries';
import { averageEpochs, type EpochResults, type Results } from '../../server/src/evaluation/evaluate';
import { evaluatedMethods, type EvaluatedId } from '../../server/src/evaluation/methods';
import type { EvaluationResponse } from '../src/api/types';

/** Des résultats imaginaires : [succès@10, AUC] par méthode, et une même marge pour tout. */
export function resultsWith(values: Record<EvaluatedId, [number, number]>, margin: number): Results {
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

export const values: Record<EvaluatedId, [number, number]> = {
  cn: [0.18, 0.64], jaccard: [0.14, 0.64], aa: [0.19, 0.645], ra: [0.185, 0.645],
  pa: [0.01, 0.81], katz: [0.188, 0.9], ppr: [0.145, 0.905], random: [0.08, 0.64],
};

export function evaluationWith(results: Results): EvaluationResponse {
  const epochs = [2015, 2017].map((year): EpochResults => ({
    ...results, year, authorCount: 500, eligibleAuthorCount: 9_000, pairCount: 500, newPairCount: 1_000, newPairsWithCommonNeighbor: 300,
  }));
  const average = averageEpochs(epochs);
  return {
    methods: evaluatedMethods.map(({ id, name }) => ({ id, name, notion: null })),
    epochs, average, discoveries: findDiscoveries(epochs, average),
  };
}
