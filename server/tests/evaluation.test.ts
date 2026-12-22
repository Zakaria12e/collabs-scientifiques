import { describe, expect, it } from 'vitest';
import {
  averageEpochs,
  judgeEpoch,
  pairsToScore,
  splitPairScores,
  standing,
  type Answers,
} from '../src/evaluation/evaluate.ts';
import { futureCollaborations } from '../src/evaluation/future.ts';
import { evaluatedMethods } from '../src/evaluation/methods.ts';
import { EPOCHS, prepareEpoch, type Epoch } from '../src/evaluation/protocol.ts';
import { runTask, shareGraph } from '../src/evaluation/tasks.ts';
import { loadHistory } from '../src/graph/history.ts';
import { predictors } from '../src/predictors/index.ts';
import { topPredictions } from '../src/predictors/ranking.ts';
import { toyGraph } from './toyGraph.ts';

const history = loadHistory();
const key = (u: number, v: number) => `${Math.min(u, v)}-${Math.max(u, v)}`;

describe.each([...EPOCHS])('tirages pour T = %i', (year) => {
  const epoch = prepareEpoch(history, year);
  const { graph } = epoch;
  const newPairs = new Set(futureCollaborations(history, year).newPairs.map(([u, v]) => key(u, v)));

  it('teste 500 auteurs distincts, de degré 5 au moins', () => {
    expect(new Set(epoch.authors).size).toBe(500);
    expect(epoch.authors.every((u) => graph.degree(u) >= 5)).toBe(true);
  });

  it('ne retient que de nouveaux collaborateurs, déjà présents en année T', () => {
    epoch.authors.forEach((u, i) => {
      expect(epoch.newCollaborators[i].size).toBeGreaterThan(0);
      for (const v of epoch.newCollaborators[i]) {
        expect(newPairs.has(key(u, v)) && graph.isPresent(v) && !graph.hasEdge(u, v)).toBe(true);
      }
    });
  });

  it("oppose de nouvelles paires à des paires qui ne se relient pas, même après T", () => {
    expect(epoch.positivePairs).toHaveLength(500);
    expect(epoch.negativePairs).toHaveLength(500);
    expect(epoch.positivePairs.every(([u, v]) => newPairs.has(key(u, v)))).toBe(true);
    for (const [u, v] of epoch.negativePairs) {
      expect(u !== v && !graph.hasEdge(u, v) && !newPairs.has(key(u, v))).toBe(true);
      expect(graph.isPresent(u) && graph.isPresent(v)).toBe(true);
    }
  });

  it('est reproductible', () => {
    const again = prepareEpoch(history, year);
    expect(again.authors).toEqual(epoch.authors);
    expect(again.negativePairs).toEqual(epoch.negativePairs);
  });
});

describe('tâches réparties entre les cœurs', () => {
  const graph = history.graphAtYear(2005);
  const shared = shareGraph(graph);
  const [[[eigenvalue]]] = runTask({ kind: 'eigenvalue', graph: shared });
  const authors = [...Array(graph.vertexCount).keys()].filter((u) => graph.degree(u) === 9).slice(0, 2);

  it("donnent exactement les prédictions de l'application", () => {
    const answers = runTask({ kind: 'predictions', graph: shared, eigenvalue, authors });
    predictors.forEach((predictor, m) => {
      authors.forEach((u, i) => {
        const expected = topPredictions(predictor.scoreFrom(graph, u), u, 10);
        expect(answers[m][i]).toEqual(expected.map(({ author }) => author));
      });
    });
  });

  it("donnent les mêmes scores que l'application pour une paire", () => {
    const pairs = authors.map((u) => [u, authors[0] + 1] as const);
    const answers = runTask({ kind: 'pairScores', graph: shared, eigenvalue, pairs });
    predictors.forEach((predictor, m) => {
      pairs.forEach(([u, v], i) => {
        const expected = predictor.scoreFrom(graph, u)[v];
        if (expected === -Infinity) expect(answers[m][i][0]).toBe(-Infinity);
        else expect(Math.abs(answers[m][i][0] - expected)).toBeLessThanOrEqual(1e-12 * expected);
      });
    });
  });

  it('tirent la référence parmi les voisins des voisins', () => {
    const answers = runTask({ kind: 'predictions', graph: shared, eigenvalue, authors });
    const reference = answers[evaluatedMethods.findIndex(({ id }) => id === 'random')];
    authors.forEach((u, i) => {
      expect(reference[i].length).toBeGreaterThan(0);
      for (const v of reference[i]) {
        expect(!graph.hasEdge(u, v) && graph.commonNeighbors(u, v).length > 0).toBe(true);
      }
    });
  });
});

/** Une époque imaginaire : 100 auteurs, dont le nouveau collaborateur est toujours l'auteur 7. */
const fakeEpoch: Epoch = {
  year: 2000,
  graph: toyGraph,
  authors: Array.from({ length: 100 }, (_, i) => i),
  newCollaborators: Array.from({ length: 100 }, () => new Set([7])),
  positivePairs: [[1, 4], [2, 5]],
  negativePairs: [[3, 5], [1, 5]],
  eligibleAuthorCount: 100,
  newPairCount: 2,
  newPairsWithCommonNeighbor: 2,
};

/** Chaque méthode réussit pour les premiers auteurs, en nombre donné. */
function answersWith(successCounts: number[]): Answers {
  return {
    predictions: successCounts.map((count) =>
      fakeEpoch.authors.map((i) => (i < count ? [3, 7] : [3, 4])),
    ),
    ...splitPairScores(fakeEpoch, successCounts.map(() => pairsToScore(fakeEpoch).map((_, i) => -i))),
  };
}

describe('jugement', () => {
  const counts = [60, 58, 20, 20, 0, 55, 20, 10];
  const results = judgeEpoch(fakeEpoch, answersWith(counts));

  it('compte les auteurs qui ont au moins une prédiction juste', () => {
    expect(results.methods.map(({ success }) => success.value)).toEqual(counts.map((count) => count / 100));
  });

  it('divise la précision par 10, même avec moins de 10 prédictions', () => {
    expect(results.methods[0].precision.value).toBeCloseTo(0.6 * 0.1, 12);
  });

  it("calcule l'AUC sur les bonnes paires", () => {
    expect(results.methods[0].auc.value).toBe(1);
  });

  it('ne désigne pas de gagnant quand les écarts sont plus petits que la marge', () => {
    const { top, tied, behind } = standing(results, 'success');
    expect(top.id).toBe('cn');
    expect(tied.map(({ id }) => id)).toEqual(['jaccard', 'katz']);
    expect(behind.map(({ id }) => id).sort()).toEqual(['aa', 'pa', 'ppr', 'ra']);
  });

  it('exige que l’écart dépasse la marge de chaque méthode et celle de l’écart', () => {
    for (const { first, second, difference, threshold, separable } of results.comparisons.success) {
      const marginOf = (id: string) => results.methods.find((method) => method.id === id)!.success.margin;
      expect(threshold).toBe(Math.max(marginOf(first), marginOf(second), difference.margin));
      expect(separable).toBe(Math.abs(difference.value) > threshold);
    }
    expect(results.comparisons.success).toHaveLength((8 * 7) / 2);
  });

  it('fait la moyenne des époques et de leurs écarts', () => {
    const other = judgeEpoch(fakeEpoch, answersWith([40, 58, 20, 20, 0, 55, 20, 10]));
    const average = averageEpochs([results, other]);
    expect(average.methods[0].success.value).toBeCloseTo(0.5, 12);
    expect(average.methods[0].success.margin).toBeLessThan(results.methods[0].success.margin);
    const [first] = average.comparisons.success;
    expect([first.first, first.second]).toEqual(['cn', 'jaccard']);
    expect(first.difference.value).toBeCloseTo(0.5 - 0.58, 12);
  });
});
