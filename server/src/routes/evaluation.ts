import { Router } from 'express';
import type { EvaluationResponse } from '../apiTypes.ts';
import { findDiscoveries } from '../evaluation/discoveries.ts';
import { evaluatedMethods } from '../evaluation/methods.ts';
import { predictors } from '../predictors/index.ts';
import type { Storage } from '../storage/index.ts';
import { notComputed } from './researchers.ts';

/** GET /api/evaluation : les résultats enregistrés par `npm run precompute`. */
export function evaluationRoutes(storage: Storage): Router {
  return Router().get('/', async (_request, response) => {
    const evaluation = await storage.readResult('evaluation');
    if (!evaluation) throw notComputed("L'évaluation n'a pas encore été calculée.");
    const { epochs, average } = evaluation;
    const body: EvaluationResponse = {
      methods: evaluatedMethods.map(({ id, name }) => ({
        id,
        name,
        notion: predictors.find((predictor) => predictor.id === id)?.notion ?? null,
      })),
      epochs,
      average,
      discoveries: findDiscoveries(epochs, average),
    };
    response.json(body);
  });
}
