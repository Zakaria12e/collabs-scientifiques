import { describe, expect, it } from 'vitest';
import { loadHistory } from '../src/graph/history.ts';
import { rememberEigenvalue } from '../src/graph/spectral.ts';
import { predictors } from '../src/predictors/index.ts';
import { contrastingAuthors, falsifyRows } from './falsify.ts';
import { startServer } from './testServer.ts';

/**
 * La route d'un chercheur ne contient rien de postérieur à T, pas même un
 * nombre ou une année.
 *
 * On compare la vraie API à une API dont tout l'avenir est faux. Si un seul
 * caractère de la réponse dépendait de l'avenir, les réponses différeraient.
 */
const history = loadHistory();
const api = await startServer(history);

/** Toutes les valeurs rangées sous une clé donnée, à n'importe quelle profondeur. */
function valuesOf(value: unknown, wanted: RegExp, key = ''): unknown[] {
  if (Array.isArray(value)) return value.flatMap((item) => valuesOf(item, wanted, key));
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([name, item]) => valuesOf(item, wanted, name));
  }
  return wanted.test(key) ? [value] : [];
}

describe.each([2005, 2010, 2017])('route d’un chercheur, T = %i', { timeout: 60_000 }, async (year) => {
  const graph = history.graphAtYear(year);
  const authors = contrastingAuthors(graph);
  const absent = [...Array(graph.vertexCount).keys()].find((u) => !graph.isPresent(u));
  const future = history.rowCountUntil(year);
  const falsified = falsifyRows(history, future, history.columns.years.length, authors);
  // λ₁ ne dépend que du passé (voir noFutureLeak.test.ts) : inutile d'attendre deux fois.
  const { largestEigenvalue } = await import('../src/graph/spectral.ts');
  rememberEigenvalue(falsified.graphAtYear(year), largestEigenvalue(graph));
  const falsifiedApi = await startServer(falsified);

  it.each(predictors.map(({ id }) => id))('ne change pas si l’avenir est faux : %s', async (method) => {
    for (const id of authors) {
      const path = `/api/researchers/${id}?year=${year}&method=${method}`;
      const [real, fake] = await Promise.all([api.request(path), falsifiedApi.request(path)]);
      expect(real.status).toBe(200);
      expect(fake.text).toBe(real.text);
    }
  });

  it('change bien si l’année T elle-même est fausse', async () => {
    // Contrôle inverse : sans lui, le test précédent pourrait ne rien détecter.
    const wrongPast = await startServer(falsifyRows(history, future - 30, future, authors));
    for (const id of authors) {
      const path = `/api/researchers/${id}?year=${year}&method=cn`;
      expect((await wrongPast.request(path)).text).not.toBe((await api.request(path)).text);
    }
  });

  it('et la révélation, elle, dépend bien de l’avenir', async () => {
    const path = `/api/researchers/${authors[0]}/reveal?year=${year}&method=cn`;
    expect((await falsifiedApi.request(path)).text).not.toBe((await api.request(path)).text);
  });

  it('ne donne que des années jusqu’à T', async () => {
    for (const id of authors) {
      const { body } = await api.request(`/api/researchers/${id}?year=${year}&method=aa`);
      const years = valuesOf(body, /year/i) as number[];
      expect(years.length).toBeGreaterThan(1);
      expect(Math.max(...years)).toBe(year);
    }
  });

  it.runIf(absent !== undefined)('ne dit pas quand un auteur absent publiera', async () => {
    const path = `/api/researchers/${absent}?year=${year}`;
    const [real, fake] = await Promise.all([api.request(path), falsifiedApi.request(path)]);
    expect(real.status).toBe(404);
    expect(real.body.error.code).toBe('not_yet_published');
    expect(fake.text).toBe(real.text);
    // Les seuls nombres du message sont le numéro demandé et T.
    expect(real.body.error.message.match(/\d+/g)).toEqual([String(absent), String(year)]);
  });
});
