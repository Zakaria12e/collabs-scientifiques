import { sumOverCommonNeighbors } from './neighborhood.ts';
import type { Predictor } from './predictor.ts';

/**
 * Adamic-Adar : s(u, v) = Σ 1 / ln k(w), pour w dans Γ(u) ∩ Γ(v).
 *
 * Un voisin commun est relié à u et à v, donc k(w) ≥ 2 et ln k(w) > 0.
 */
export const adamicAdar: Predictor = {
  id: 'aa',
  name: 'Adamic-Adar',
  scoreFrom: (graph, u) => sumOverCommonNeighbors(graph, u, (degree) => 1 / Math.log(degree)),
};
