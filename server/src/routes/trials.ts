import { Router } from 'express';
import type { CollaborationHistory } from '../graph/history.ts';
import { buildReveal } from '../researchers/reveal.ts';
import type { Storage, Trial } from '../storage/index.ts';
import { readMethod, readResearcher, readTrialRequest, readYear } from './parameters.ts';

/** GET, POST et DELETE /api/trials : l'historique des révélations de la démo. */
export function trialRoutes(history: CollaborationHistory, storage: Storage): Router {
  const router = Router();

  const summary = async () => {
    const trials = await storage.listTrials();
    const total = (pick: (trial: Trial) => number) => trials.reduce((sum, t) => sum + pick(t), 0);
    return {
      count: trials.length,
      correct: total(({ correct }) => correct),
      predictionCount: total(({ predictionCount }) => predictionCount),
      trials,
    };
  };

  router.get('/', async (_request, response) => {
    response.json(await summary());
  });

  router.post('/', async (request, response) => {
    const body = readTrialRequest(request.body);
    const past = history.pastOf(readYear(body.year));
    const predictor = readMethod(body.method);
    const researcher = readResearcher(body.researcher, history, past);
    // Le résultat est recalculé ici : celui du client n'est jamais cru sur parole.
    const { correct, predictionCount } = buildReveal(history, past.year, researcher, predictor);
    await storage.addTrial({
      researcher,
      year: past.year,
      method: predictor.id,
      correct,
      predictionCount,
      createdAt: new Date().toISOString(),
    });
    response.status(201).json(await summary());
  });

  router.delete('/', async (_request, response) => {
    await storage.clearTrials();
    response.json(await summary());
  });

  return router;
}
