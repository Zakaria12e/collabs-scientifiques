import { predictors } from '../predictors/index.ts';
import { standing, type Comparison, type EpochResults, type MethodResult, type Results } from './evaluate.ts';
import type { EvaluatedId } from './methods.ts';
import type { Estimate } from './metrics.ts';

/**
 * Les quatre découvertes, avec leurs chiffres. Une découverte vaut `null` si
 * les résultats ne la prouvent pas : on ne l'affiche alors pas.
 */
export interface Discoveries {
  /** 1. Prédire le futur est difficile : même les meilleures méthodes échouent souvent. */
  hardToPredict: { bestMethods: EvaluatedId[]; bestSuccess: Estimate };
  /**
   * 2. Une bonne AUC peut mentir : une méthode bat celles de voisinage en AUC,
   * mais fait moins bien que le hasard parmi les voisins des voisins.
   */
  misleadingAuc: {
    id: EvaluatedId;
    auc: Estimate;
    neighborhoodAuc: Estimate;
    success: Estimate;
    referenceSuccess: Estimate;
  } | null;
  /** 3. La part des nouvelles paires sans voisin commun, à chaque époque. */
  noCommonNeighbor: { year: number; share: number }[];
  /**
   * 4. Le meilleur compromis : la seule méthode en tête, ou à égalité en tête,
   * à la fois en succès@10 et en AUC.
   */
  bestCompromise: {
    id: EvaluatedId;
    success: Estimate;
    auc: Estimate;
    neighborhoodAuc: Estimate;
  } | null;
}

export function findDiscoveries(epochs: readonly EpochResults[], average: Results): Discoveries {
  const result = (id: EvaluatedId) => average.methods.find((method) => method.id === id)!;
  const neighborhood = predictors.filter(({ notion }) => notion === 'Voisinage').map(({ id }) => id);
  const neighborhoodAuc = neighborhood
    .map((id) => result(id).auc)
    .reduce((best, auc) => (auc.value > best.value ? auc : best));
  const beatsNeighborhoodInAuc = (id: EvaluatedId) =>
    neighborhood.every((other) => isProvenAbove(average.comparisons.auc, id, other));

  const leaders = (measure: 'success' | 'auc'): MethodResult[] => {
    const { top, tied } = standing(average, measure);
    return [top, ...tied];
  };
  const successLeaders = leaders('success');
  const aucLeaders = leaders('auc');

  const misleading = average.methods.find(
    ({ id }) =>
      id !== 'random' &&
      beatsNeighborhoodInAuc(id) &&
      isProvenAbove(average.comparisons.success, 'random', id),
  );
  const compromises = successLeaders.filter(
    ({ id }) => aucLeaders.some((leader) => leader.id === id) && beatsNeighborhoodInAuc(id),
  );

  return {
    hardToPredict: {
      bestMethods: successLeaders.map(({ id }) => id),
      bestSuccess: successLeaders[0].success,
    },
    misleadingAuc: misleading
      ? {
          id: misleading.id,
          auc: misleading.auc,
          neighborhoodAuc,
          success: misleading.success,
          referenceSuccess: result('random').success,
        }
      : null,
    noCommonNeighbor: epochs.map(({ year, newPairCount, newPairsWithCommonNeighbor }) => ({
      year,
      share: 1 - newPairsWithCommonNeighbor / newPairCount,
    })),
    bestCompromise:
      compromises.length === 1
        ? {
            id: compromises[0].id,
            success: compromises[0].success,
            auc: compromises[0].auc,
            neighborhoodAuc,
          }
        : null,
  };
}

/** Vrai si `id` dépasse `other` d'un écart supérieur à la marge. */
function isProvenAbove(comparisons: readonly Comparison[], id: EvaluatedId, other: EvaluatedId): boolean {
  return comparisons.some(
    ({ first, second, difference, separable }) =>
      separable &&
      ((first === id && second === other && difference.value > 0) ||
        (first === other && second === id && difference.value < 0)),
  );
}
