import { keepCandidates } from './candidates.ts';
import type { Predictor } from './predictor.ts';

/** Attachement préférentiel : s(u, v) = k(u) · k(v). */
export const preferentialAttachment: Predictor = {
  id: 'pa',
  name: 'Attachement préférentiel',
  notion: 'Degrés',
  scoreFrom(graph, u) {
    const scores = new Float64Array(graph.vertexCount);
    for (let v = 0; v < scores.length; v++) scores[v] = graph.degree(u) * graph.degree(v);
    return keepCandidates(graph, u, scores);
  },
};
