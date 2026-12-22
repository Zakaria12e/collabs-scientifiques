import type { Predictor } from './predictor.ts';

/** Attachement préférentiel : s(u, v) = k(u) · k(v). */
export const preferentialAttachment: Predictor = {
  id: 'pa',
  name: 'Attachement préférentiel',
  scoreFrom(graph, u) {
    const scores = new Float64Array(graph.vertexCount);
    for (let v = 0; v < graph.vertexCount; v++) {
      if (v !== u) scores[v] = graph.degree(u) * graph.degree(v);
    }
    return scores;
  },
};
