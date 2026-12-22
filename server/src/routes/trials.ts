import { Router } from 'express';
import type { Trial, TrialSource, TrialSummary, TrialTotals } from '../apiTypes.ts';
import type { CollaborationHistory } from '../graph/history.ts';
import { buildReveal } from '../researchers/reveal.ts';
import type { Storage } from '../storage/index.ts';
import { readMethod, readResearcher, readTrialRequest, readYear } from './parameters.ts';

/** GET, POST et DELETE /api/trials : l'historique des révélations de la démo. */
export function trialRoutes(history: CollaborationHistory, storage: Storage): Router {
  const router = Router();

  const summary = async (): Promise<TrialSummary> => {
    const trials = await storage.listTrials();
    return { random: totalsOf(trials, 'random'), success: totalsOf(trials, 'success'), trials };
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
      source: body.source,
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

function totalsOf(trials: readonly Trial[], source: TrialSource): TrialTotals {
  const chosen = trials.filter((trial) => trial.source === source);
  return {
    count: chosen.length,
    correct: chosen.reduce((sum, { correct }) => sum + correct, 0),
    predictionCount: chosen.reduce((sum, { predictionCount }) => sum + predictionCount, 0),
  };
}
