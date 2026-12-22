import { Router } from 'express';
import { z } from 'zod';
import type { CollaborationHistory } from '../graph/history.ts';
import { pickRandom, pickSuccess } from '../researchers/picks.ts';
import { buildProfile, MAX_SHOWN_COLLABORATORS } from '../researchers/profile.ts';
import { buildReveal } from '../researchers/reveal.ts';
import type { Storage } from '../storage/index.ts';
import { ApiError } from './errors.ts';
import { readMethod, readResearcher, readYear } from './parameters.ts';

export function researcherRoutes(history: CollaborationHistory, storage: Storage): Router {
  const router = Router();
  /** Pour chaque année et chaque méthode, les cas réussis pas encore écartés. */
  const remainingCases = new Map<string, number[]>();

  // GET /api/researchers/pick?mode=random|success&year=2017&method=aa
  router.get('/pick', async (request, response) => {
    const { success, data: mode } = z.enum(['random', 'success']).safeParse(request.query.mode);
    if (!success) {
      throw new ApiError(400, 'invalid_mode', 'Précisez mode=random ou mode=success.');
    }
    const year = readYear(request.query.year);
    const predictor = readMethod(request.query.method);
    if (mode === 'random') {
      response.json({ id: pickRandom(history.graphAtYear(year)), mode, year });
      return;
    }

    const allCases = (await storage.readResult('successCases'))?.[year];
    if (!allCases) throw notComputed("La liste des cas réussis n'a pas encore été calculée.");
    // Au-delà de 60 collaborateurs, une partie du réseau serait masquée à l'écran.
    const graph = history.graphAtYear(year);
    const cases = allCases.filter((u) => graph.degree(u) <= MAX_SHOWN_COLLABORATORS);

    const key = `${year}-${predictor.id}`;
    if (!remainingCases.has(key)) remainingCases.set(key, [...cases]);
    const id = await pickSuccess(history, year, predictor, remainingCases.get(key)!);
    if (id === null) {
      throw new ApiError(404, 'no_success_case', noSuccessMessage(year, predictor.name, cases.length));
    }
    response.json({ id, mode, year, method: predictor.id });
  });

  // GET /api/researchers/:id?year=2017&method=aa : uniquement ce qu'on savait en année T.
  router.get('/:id', (request, response) => {
    const past = history.pastOf(readYear(request.query.year));
    const predictor = readMethod(request.query.method);
    const id = readResearcher(request.params.id, history, past);
    response.json(buildProfile(past, id, predictor));
  });

  // GET /api/researchers/:id/reveal?year=2017&method=aa : la suite, T+1 et T+2.
  router.get('/:id/reveal', (request, response) => {
    const past = history.pastOf(readYear(request.query.year));
    const predictor = readMethod(request.query.method);
    const id = readResearcher(request.params.id, history, past);
    response.json(buildReveal(history, past.year, id, predictor));
  });

  return router;
}

/** Dit exactement ce qui a été cherché : la liste vient d'Adamic-Adar, pas de tous les auteurs. */
function noSuccessMessage(year: number, methodName: string, caseCount: number): string {
  if (caseCount === 0) {
    return `En ${year}, Adamic-Adar n'a 3 bonnes prédictions pour aucun chercheur. Choisissez une autre année.`;
  }
  return `En ${year}, aucun des ${caseCount} cas réussis avec Adamic-Adar ne l'est aussi avec la méthode « ${methodName} ». Choisissez une autre méthode ou une autre année.`;
}

export function notComputed(what: string): ApiError {
  return new ApiError(503, 'not_computed', `${what} Lancez : npm run precompute`);
}
