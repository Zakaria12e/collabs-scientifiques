import { sumOverCommonNeighbors } from './neighborhood.ts';
import type { Predictor } from './predictor.ts';

/** Allocation de ressources : s(u, v) = Σ 1 / k(w), pour w dans Γ(u) ∩ Γ(v). */
export const resourceAllocation: Predictor = {
  id: 'ra',
  name: 'Allocation de ressources',
  scoreFrom: (graph, u) => sumOverCommonNeighbors(graph, u, (degree) => 1 / degree),
};
