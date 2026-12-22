import { keepCandidates } from './candidates.ts';
import { sumOverCommonNeighbors } from './neighborhood.ts';
import type { Predictor } from './predictor.ts';

/** Voisins communs : s(u, v) = |Γ(u) ∩ Γ(v)|. */
export const commonNeighbors: Predictor = {
  id: 'cn',
  name: 'Voisins communs',
  notion: 'Voisinage',
  scoreFrom(graph, u) {
    return keepCandidates(graph, u, sumOverCommonNeighbors(graph, u, () => 1));
  },
};
