import { describe, expect, it } from 'vitest';
import { futureCollaborations } from '../src/evaluation/future.ts';
import { loadHistory } from '../src/graph/history.ts';
import { rememberEigenvalue } from '../src/graph/spectral.ts';
import { predictors } from '../src/predictors/index.ts';
import { drawPool } from '../src/researchers/picks.ts';
import { countCorrect } from '../src/researchers/reveal.ts';
import type { Profile, Reveal } from '../src/apiTypes.ts';
import { contrastingAuthors } from './falsify.ts';
import { startServer } from './testServer.ts';

const history = loadHistory();
const year = 2017;
const graph = history.graphAtYear(year);
rememberEigenvalue(graph, 152.96404372299983);
const [hub, leaf, ordinary] = contrastingAuthors(graph);
const { request, storage } = await startServer(history);

const profileOf = async (id: number, method = 'aa', from = year): Promise<Profile> =>
  (await request(`/api/researchers/${id}?year=${from}&method=${method}`)).body;
const revealOf = async (id: number, method = 'aa', from = year): Promise<Reveal> =>
  (await request(`/api/researchers/${id}/reveal?year=${from}&method=${method}`)).body;

describe('GET /api/network', () => {
  it('donne les mesures du graphe à l’année T', async () => {
    const { status, body } = await request('/api/network?year=2017');
    expect(status).toBe(200);
    expect(body).toMatchObject({
      year: 2017,
      timeline: { firstYear: 2005, lastYear: 2017 },
      authorCount: 235_868,
      edgeCount: 967_632,
      maxDegree: 382,
    });
    expect(body.largestEigenvalue).toBeCloseTo(152.964, 3);
  });
});

describe('GET /api/researchers/:id', () => {
  it('affiche 60 collaborateurs au plus, les plus fréquents, et compte les autres', async () => {
    const { collaborators } = await profileOf(hub);
    expect(collaborators.total).toBe(382);
    expect(collaborators.shown).toHaveLength(60);
    expect(collaborators.hidden).toBe(322);
    const articles = collaborators.shown.map((c) => c.articles);
    expect(articles).toEqual([...articles].sort((a, b) => b - a));
  });

  it('convient à un chercheur qui n’a qu’un collaborateur', async () => {
    const profile = await profileOf(leaf);
    expect(profile.collaborators).toMatchObject({ total: 1, hidden: 0 });
    expect(profile.edges).toEqual([]);
  });

  it('donne exactement les vrais liens entre collaborateurs affichés', async () => {
    const { collaborators, edges } = await profileOf(ordinary);
    const ids = collaborators.shown.map(({ id }) => id);
    const expected = ids.flatMap((a) => ids.filter((b) => a < b && graph.hasEdge(a, b)).map((b) => `${a}-${b}`));
    expect(edges.map(({ source, target }) => `${source}-${target}`).sort()).toEqual(expected.sort());
  });

  it('fait commencer l’historique à la première publication', async () => {
    const { firstYear, history: years, collaborators } = await profileOf(ordinary);
    expect(years[0].year).toBe(firstYear);
    expect(years[0].newCollaborators).toBeGreaterThan(0);
    expect(years.at(-1)!.year).toBe(year);
    expect(years.reduce((sum, y) => sum + y.newCollaborators, 0)).toBe(collaborators.total);
  });

  it.each(predictors.map(({ id }) => id))('justifie ses prédictions : %s', async (method) => {
    const { predictions } = await profileOf(ordinary, method);
    // Même score, même rang ; sinon le rang compte tous ceux qui sont devant.
    predictions.forEach(({ rank, tiedCount, score }, i) => {
      const shownWithSameScore = predictions.filter((p) => Math.fround(p.score) === Math.fround(score));
      expect(rank).toBe(1 + predictions.findIndex((p) => Math.fround(p.score) === Math.fround(score)));
      expect(rank).toBeLessThanOrEqual(i + 1);
      expect(tiedCount).toBeGreaterThanOrEqual(shownWithSameScore.length);
    });
    expect(predictions.length).toBeGreaterThan(0);
    for (const { id, commonNeighbors, distance, path } of predictions) {
      expect(graph.hasEdge(ordinary, id)).toBe(false);
      expect(commonNeighbors.map((w) => w.id)).toEqual(graph.commonNeighbors(ordinary, id));
      if (commonNeighbors.length > 0) {
        expect([distance, path]).toEqual([2, null]);
      } else if (path) {
        // Le chemin suit de vraies arêtes, du chercheur à la prédiction.
        expect(distance).toBe(path.length - 1);
        expect(distance).toBeGreaterThan(2);
        expect([path[0], path.at(-1)]).toEqual([ordinary, id]);
        for (let i = 1; i < path.length; i++) expect(graph.hasEdge(path[i - 1], path[i])).toBe(true);
      } else {
        expect(distance).toBeNull();
      }
    }
  });
});

describe('GET /api/researchers/:id/reveal', () => {
  const newPairs = futureCollaborations(history, year).newPairs;
  const truth = (u: number) =>
    newPairs.filter((pair) => pair.includes(u)).map(([a, b]) => (a === u ? b : a)).sort((a, b) => a - b);
  // Un auteur qui a beaucoup de nouveaux collaborateurs : tous les cas se présentent.
  const busy = newPairs.map(([u]) => u).find((u) => truth(u).length >= 25)!;

  it.each(predictors.map(({ id }) => id))('est cohérente avec les prédictions : %s', async (method) => {
    const [{ predictions }, reveal] = await Promise.all([profileOf(busy, method), revealOf(busy, method)]);
    expect(reveal.collaborations.map(({ id }) => id).sort((a, b) => a - b)).toEqual(truth(busy));
    expect(reveal.predictionCount).toBe(predictions.length);
    expect(reveal.revealedYears).toEqual([2018, 2019]);

    const rankOf = new Map(predictions.map(({ id, rank }) => [id, rank]));
    for (const { id, status, rank, tiedCount, commonNeighbors } of reveal.collaborations) {
      expect(status === 'predicted').toBe(rankOf.has(id));
      if (status === 'predicted') expect(rank).toBe(rankOf.get(id));
      // Un rang de 10 ou moins n'est possible qu'à égalité avec des prédictions affichées.
      if (status === 'missed') expect(rank! + tiedCount! - 1).toBeGreaterThan(10);
      if (status === 'unscored') expect(rank).toBeNull();
      expect(commonNeighbors.map((w) => w.id)).toEqual(graph.commonNeighbors(busy, id));
    }
    expect(reveal.correct).toBe(reveal.collaborations.filter((c) => c.status === 'predicted').length);
    const predictor = predictors.find(({ id }) => id === method)!;
    expect(countCorrect(history, year, busy, predictor)).toBe(reveal.correct);
  });

  it('distingue un collaborateur qui n’avait encore rien publié en année T', async () => {
    const early = history.graphAtYear(2009);
    const pair = futureCollaborations(history, 2009).newPairs.find(([u, v]) => early.isPresent(u) && !early.isPresent(v))!;
    const { collaborations } = await revealOf(pair[0], 'aa', 2009);
    expect(collaborations.find(({ id }) => id === pair[1])).toMatchObject({ status: 'newcomer', rank: null });
  });
});

describe('erreurs', () => {
  it.each([
    ['/api/researchers/999999', 404, "Le chercheur 999999 n'existe pas. Choisissez un numéro entre 0 et 235867."],
    ['/api/researchers/abc', 404, "Le chercheur abc n'existe pas. Choisissez un numéro entre 0 et 235867."],
    ['/api/researchers/5?year=2018', 400, 'Choisissez une année entre 2005 et 2017.'],
    ['/api/researchers/5?year=', 400, 'Choisissez une année entre 2005 et 2017.'],
    ['/api/researchers/5?year=2010&year=2011', 400, 'Choisissez une année entre 2005 et 2017.'],
    ['/api/researchers/5?method=learned', 400, 'Choisissez parmi : cn, jaccard, aa, ra, pa, katz, ppr.'],
    ['/api/researchers/pick', 400, 'mode=random ou mode=success'],
    ['/api/researchers/pick?mode=success', 503, 'npm run precompute'],
    ['/api/evaluation', 503, 'npm run precompute'],
    ['/api/inconnu', 404, "La route GET /api/inconnu n'existe pas."],
  ])('%s', async (path, status, message) => {
    const response = await request(path);
    expect(response.status).toBe(status);
    expect(response.body.error.message).toContain(message);
  });
});

describe('GET /api/researchers/pick', () => {
  it('tire parmi ceux qui ont 8 à 30 collaborateurs et une nouvelle collaboration possible à prédire', async () => {
    const early = history.graphAtYear(2008);
    const ids = new Set<number>();
    for (let i = 0; i < 20; i++) {
      const { body } = await request('/api/researchers/pick?mode=random&year=2008');
      ids.add(body.id);
      const degree = early.degree(body.id);
      expect(degree >= 8 && degree <= 30).toBe(true);
      const { collaborations } = await revealOf(body.id, 'cn', 2008);
      expect(collaborations.some(({ status }) => status !== 'newcomer')).toBe(true);
    }
    expect(ids.size).toBeGreaterThan(15);
  });

  it('n’oublie personne et n’ajoute personne', () => {
    const { authors, readableCount } = drawPool(history, 2008);
    const early = history.graphAtYear(2008);
    const readable = [...Array(early.vertexCount).keys()].filter((u) => early.degree(u) >= 8 && early.degree(u) <= 30);
    expect(readable).toHaveLength(readableCount);
    // Recalculé ligne par ligne, sans passer par le code de l'évaluation.
    const expected = readable.filter((u) =>
      history
        .collaborationsBetween(u, 2009, 2010)
        .some(({ author }) => early.isPresent(author) && !early.hasEdge(u, author)),
    );
    expect(authors).toEqual(expected);
  });

  it('n’influence pas les prédictions : tiré au hasard ou cherché par numéro, même réponse', { timeout: 60_000 }, async () => {
    // Un second serveur, où personne n'a jamais été tiré au hasard.
    const untouched = await startServer(history);
    for (let i = 0; i < 3; i++) {
      const { body: pick } = await request('/api/researchers/pick?mode=random&year=2017');
      for (const { id: method } of predictors) {
        const path = `/api/researchers/${pick.id}?year=2017&method=${method}`;
        const [drawn, searched] = await Promise.all([request(path), untouched.request(path)]);
        expect(drawn.status).toBe(200);
        expect(drawn.text).toBe(searched.text);
      }
    }
  });

  it('ne propose jamais un cas réussi de plus de 60 collaborateurs', async () => {
    await storage.writeResult('successCases', { 2016: [hub], 2017: [hub, ordinary] });
    for (let i = 0; i < 10; i++) {
      expect((await request('/api/researchers/pick?mode=success&year=2017')).body.id).toBe(ordinary);
    }
    expect((await request('/api/researchers/pick?mode=success&year=2016')).status).toBe(404);
  });

  it('explique clairement l’absence de cas réussi', async () => {
    await storage.writeResult('successCases', { 2016: [], 2017: [leaf] });
    const none = await request('/api/researchers/pick?mode=success&year=2016');
    expect(none.status).toBe(404);
    expect(none.body.error.message).toBe(
      "En 2016, Adamic-Adar n'a 3 bonnes prédictions pour aucun chercheur. Choisissez une autre année.",
    );
    const other = await request('/api/researchers/pick?mode=success&year=2017&method=pa');
    expect(other.body.error).toEqual({
      code: 'no_success_case',
      message:
        "En 2017, aucun des 1 cas réussis avec Adamic-Adar ne l'est aussi avec la méthode « Attachement préférentiel ». Choisissez une autre méthode ou une autre année.",
    });
  });
});

describe('/api/trials', () => {
  const send = (body: unknown) => request('/api/trials', { method: 'POST', body });
  const none = { count: 0, correct: 0, predictionCount: 0 };

  it('recalcule le résultat et refuse celui du client', async () => {
    const trial = { researcher: ordinary, year, method: 'katz', source: 'random' };
    expect((await send({ ...trial, correct: 10 })).status).toBe(400);
    expect((await request('/api/trials')).body).toEqual({ random: none, success: none, trials: [] });

    const { status, body } = await send(trial);
    const { correct, predictionCount } = await revealOf(ordinary, 'katz');
    expect(status).toBe(201);
    expect(body.random).toEqual({ count: 1, correct, predictionCount });
    expect(body.trials).toMatchObject([{ ...trial, correct, predictionCount }]);
  });

  it('compte à part les tirages au hasard et les cas réussis, sans total', async () => {
    const { body } = await send({ researcher: hub, year, method: 'aa', source: 'success' });
    const { correct, predictionCount } = await revealOf(hub);
    expect(body.random.count).toBe(1);
    expect(body.success).toEqual({ count: 1, correct, predictionCount });
    expect(Object.keys(body).sort()).toEqual(['random', 'success', 'trials']);
  });

  it('refuse une recherche par numéro, un contenu illisible ou un chercheur inconnu', async () => {
    const trial = { researcher: ordinary, year, method: 'aa' };
    expect((await send(trial)).status).toBe(400);
    expect((await send({ ...trial, source: 'search' })).status).toBe(400);
    expect((await send('{abc')).body.error.code).toBe('invalid_body');
    expect((await send({ ...trial, researcher: 999_999, source: 'random' })).status).toBe(404);
  });

  it('s’efface', async () => {
    const { body } = await request('/api/trials', { method: 'DELETE' });
    expect(body).toEqual({ random: none, success: none, trials: [] });
  });
});
