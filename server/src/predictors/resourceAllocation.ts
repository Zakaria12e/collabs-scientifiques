import { keepCandidates } from './candidates.ts';
import { sumOverCommonNeighbors } from './neighborhood.ts';
import type { Predictor } from './predictor.ts';

/** 1 / k(w) : un voisin commun partage son poids entre tous ses voisins. */
export const resourceAllocationWeight = (degree: number) => 1 / degree;

/** Allocation de ressources : s(u, v) = Σ 1 / k(w), pour w dans Γ(u) ∩ Γ(v). */
export const resourceAllocation: Predictor = {
  id: 'ra',
  name: 'Allocation de ressources',
  notion: 'Voisinage',
  scoreFrom(graph, u) {
    return keepCandidates(graph, u, sumOverCommonNeighbors(graph, u, resourceAllocationWeight));
  },
};
