import { describe, expect, it } from 'vitest';
import { findContenders, keepSuccesses } from '../src/evaluation/successCases.ts';
import { runTask, shareGraph } from '../src/evaluation/tasks.ts';
import { loadHistory } from '../src/graph/history.ts';
import { predictors } from '../src/predictors/index.ts';
import { pickSuccess } from '../src/researchers/picks.ts';
import { countCorrect } from '../src/researchers/reveal.ts';

const history = loadHistory();
const year = 2005;
const graph = history.graphAtYear(year);
const methodOf = (id: string) => predictors.find((predictor) => predictor.id === id)!;

describe('cas réussis avec Adamic-Adar', { timeout: 60_000 }, () => {
  const contenders = findContenders(history, year);
  const authors = contenders.map(({ author }) => author);
  const [predictions] = runTask({
    kind: 'predictions',
    graph: shareGraph(graph),
    eigenvalue: 63.0484,
    authors,
    methodIds: ['aa'],
  });
  const cases = keepSuccesses(contenders, predictions);

  it('sont exactement les auteurs dont la révélation donne 3 bonnes prédictions ou plus', () => {
    const expected = authors.filter((u) => countCorrect(history, year, u, methodOf('aa')) >= 3);
    expect(cases.length).toBeGreaterThan(0);
    expect(cases).toEqual(expected);
  });

  it('n’oublient aucun auteur écarté d’avance', () => {
    const considered = new Set(authors);
    // Un auteur sur 40 parmi ceux qui ont été écartés : aucun ne doit réussir.
    for (let u = 0; u < graph.vertexCount; u += 40) {
      if (considered.has(u) || !graph.isPresent(u)) continue;
      expect(countCorrect(history, year, u, methodOf('aa'))).toBeLessThan(3);
    }
  });

  it('servent de liste pour les autres méthodes, vérifiées en direct', async () => {
    const remaining = [...cases];
    const author = await pickSuccess(history, year, methodOf('ra'), remaining);
    expect(cases).toContain(author);
    expect(countCorrect(history, year, author!, methodOf('ra'))).toBeGreaterThanOrEqual(3);
  });

  it('écartent les auteurs qui ne conviennent pas, puis abandonnent', async () => {
    const failures = authors.filter((u) => countCorrect(history, year, u, methodOf('pa')) < 3).slice(0, 5);
    expect(failures).toHaveLength(5);
    expect(await pickSuccess(history, year, methodOf('pa'), failures)).toBeNull();
    expect(failures).toEqual([]);
  });
});
