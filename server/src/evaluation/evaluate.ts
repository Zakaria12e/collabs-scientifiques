import type { Pair } from '../graph/graph.ts';
import { evaluatedMethods, type EvaluatedId } from './methods.ts';
import {
  areaUnderCurve,
  averageEstimates,
  estimateMean,
  estimateShare,
  playDuels,
  type Duels,
  type Estimate,
} from './metrics.ts';
import { PREDICTION_COUNT, type Epoch } from './protocol.ts';

export interface MethodResult {
  id: EvaluatedId;
  /**
   * Part des auteurs dont au moins une des 10 prédictions est juste, parmi ceux
   * qui ont eu de nouvelles collaborations.
   */
  success: Estimate;
  /** Part de prédictions justes parmi les 10. */
  precision: Estimate;
  auc: Estimate;
}

/** Écart entre deux méthodes, mesuré sur les mêmes auteurs ou les mêmes paires. */
export interface Comparison {
  first: EvaluatedId;
  second: EvaluatedId;
  /** Mesure de `first` moins mesure de `second`, avec la marge de cet écart. */
  difference: Estimate;
  /** L'écart doit dépasser ce seuil pour départager les deux méthodes. */
  threshold: number;
  separable: boolean;
}

export interface Results {
  methods: MethodResult[];
  comparisons: { success: Comparison[]; auc: Comparison[] };
}

export interface EpochResults extends Results {
  year: number;
  authorCount: number;
  eligibleAuthorCount: number;
  pairCount: number;
  newPairCount: number;
  newPairsWithCommonNeighbor: number;
}

/** Les réponses des méthodes, dans l'ordre de `evaluatedMethods`. */
export interface Answers {
  /** predictions[méthode][auteur] : au plus 10 auteurs, du meilleur au moins bon. */
  predictions: number[][][];
  positiveScores: number[][];
  negativeScores: number[][];
}

/** Compare les réponses des méthodes à ce qui s'est vraiment passé. */
export function judgeEpoch(epoch: Epoch, answers: Answers): EpochResults {
  // hits[méthode][auteur] : nombre de prédictions justes.
  const hits = answers.predictions.map((byAuthor) =>
    byAuthor.map(
      (predictions, i) => predictions.filter((v) => epoch.newCollaborators[i].has(v)).length,
    ),
  );
  const duels = evaluatedMethods.map((_, m) =>
    playDuels(answers.positiveScores[m], answers.negativeScores[m]),
  );

  const methods = evaluatedMethods.map(
    ({ id }, m): MethodResult => ({
      id,
      success: estimateShare(hits[m].map((count) => count > 0)),
      // On divise toujours par 10, même si la méthode a trouvé moins de candidats.
      precision: estimateMean(hits[m].map((count) => count / PREDICTION_COUNT)),
      auc: areaUnderCurve(duels[m]),
    }),
  );

  return {
    year: epoch.year,
    authorCount: epoch.authors.length,
    eligibleAuthorCount: epoch.eligibleAuthorCount,
    pairCount: epoch.positivePairs.length,
    newPairCount: epoch.newPairCount,
    newPairsWithCommonNeighbor: epoch.newPairsWithCommonNeighbor,
    methods,
    comparisons: {
      success: comparePairs(methods, 'success', (a, b) =>
        estimateMean(hits[a].map((count, i) => Number(count > 0) - Number(hits[b][i] > 0))),
      ),
      auc: comparePairs(methods, 'auc', (a, b) => duelDifference(duels[a], duels[b])),
    },
  };
}

/** Moyenne des époques. Les tirages d'auteurs sont indépendants d'une époque à l'autre. */
export function averageEpochs(epochs: readonly Results[]): Results {
  const average = (pick: (epoch: Results) => Estimate) => averageEstimates(epochs.map(pick));
  const methods = epochs[0].methods.map(
    ({ id }, m): MethodResult => ({
      id,
      success: average((epoch) => epoch.methods[m].success),
      precision: average((epoch) => epoch.methods[m].precision),
      auc: average((epoch) => epoch.methods[m].auc),
    }),
  );
  const compare = (measure: 'success' | 'auc') => {
    let position = 0;
    return comparePairs(methods, measure, () => {
      const p = position++;
      return average((epoch) => epoch.comparisons[measure][p].difference);
    });
  };
  return { methods, comparisons: { success: compare('success'), auc: compare('auc') } };
}

/**
 * Compare les méthodes deux à deux.
 *
 * Deux méthodes ne sont départagées que si leur écart dépasse à la fois la
 * marge de chacune et la marge de l'écart lui-même. Sinon, on ne conclut pas.
 */
function comparePairs(
  methods: readonly MethodResult[],
  measure: 'success' | 'auc',
  differenceOf: (a: number, b: number) => Estimate,
): Comparison[] {
  const comparisons: Comparison[] = [];
  for (let a = 0; a < methods.length; a++) {
    for (let b = a + 1; b < methods.length; b++) {
      const difference = differenceOf(a, b);
      const threshold = Math.max(
        methods[a][measure].margin,
        methods[b][measure].margin,
        difference.margin,
      );
      comparisons.push({
        first: methods[a].id,
        second: methods[b].id,
        difference,
        threshold,
        separable: Math.abs(difference.value) > threshold,
      });
    }
  }
  return comparisons;
}

function duelDifference(a: Duels, b: Duels): Estimate {
  return areaUnderCurve({
    positives: a.positives.map((share, i) => share - b.positives[i]),
    negatives: a.negatives.map((share, i) => share - b.negatives[i]),
  });
}

export interface Standing {
  /** La méthode de meilleure mesure. Ce n'est pas forcément une gagnante. */
  top: MethodResult;
  /** Celles qu'on ne peut pas départager de `top`. Si la liste est vide, `top` gagne. */
  tied: MethodResult[];
  /** Celles qui sont nettement derrière `top`. */
  behind: MethodResult[];
}

/** Situe toutes les méthodes par rapport à la mieux placée, sans la référence. */
export function standing(results: Results, measure: 'success' | 'auc'): Standing {
  const methods = results.methods
    .filter(({ id }) => id !== 'random')
    .sort((a, b) => b[measure].value - a[measure].value);
  const [top, ...others] = methods;
  const isSeparable = (id: EvaluatedId) =>
    results.comparisons[measure].some(
      ({ first, second, separable }) =>
        separable && ((first === top.id && second === id) || (first === id && second === top.id)),
    );
  return {
    top,
    tied: others.filter(({ id }) => !isSeparable(id)),
    behind: others.filter(({ id }) => isSeparable(id)),
  };
}

/** Toutes les paires d'une époque, positives d'abord : l'ordre attendu par `splitPairScores`. */
export function pairsToScore(epoch: Epoch): Pair[] {
  return [...epoch.positivePairs, ...epoch.negativePairs];
}

export function splitPairScores(
  epoch: Epoch,
  scores: number[][],
): Pick<Answers, 'positiveScores' | 'negativeScores'> {
  const count = epoch.positivePairs.length;
  return {
    positiveScores: scores.map((byPair) => byPair.slice(0, count)),
    negativeScores: scores.map((byPair) => byPair.slice(count)),
  };
}
