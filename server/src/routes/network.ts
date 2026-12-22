import { Router } from 'express';
import type { NetworkResponse } from '../apiTypes.ts';
import type { CollaborationHistory } from '../graph/history.ts';
import { largestEigenvalue } from '../graph/spectral.ts';
import { graphStatistics, type GraphStatistics } from '../graph/statistics.ts';
import { FIRST_YEAR, LAST_YEAR } from '../timeline.ts';
import { readYear } from './parameters.ts';

/** GET /api/network?year=2017 : le graphe à la fin de l'année T, en quelques chiffres. */
export function networkRoutes(history: CollaborationHistory): Router {
  const statistics = new Map<number, GraphStatistics>();
  return Router().get('/', (request, response) => {
    const year = readYear(request.query.year);
    const graph = history.graphAtYear(year);
    if (!statistics.has(year)) statistics.set(year, graphStatistics(graph));
    response.json({
      year,
      timeline: { firstYear: FIRST_YEAR, lastYear: LAST_YEAR },
      ...statistics.get(year)!,
      largestEigenvalue: largestEigenvalue(graph),
    } satisfies NetworkResponse);
  });
}
