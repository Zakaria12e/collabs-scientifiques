import { keepCandidates } from './candidates.ts';
import { sumOverCommonNeighbors } from './neighborhood.ts';
import type { Predictor } from './predictor.ts';

/** 1 / ln k(w) : un voisin commun très connecté compte moins. */
export const adamicAdarWeight = (degree: number) => 1 / Math.log(degree);

/**
 * Adamic-Adar : s(u, v) = Σ 1 / ln k(w), pour w dans Γ(u) ∩ Γ(v).
 *
 * Un voisin commun est relié à u et à v, donc k(w) ≥ 2 et ln k(w) > 0.
 */
export const adamicAdar: Predictor = {
  id: 'aa',
  name: 'Adamic-Adar',
  notion: 'Voisinage',
  scoreFrom(graph, u) {
    return keepCandidates(graph, u, sumOverCommonNeighbors(graph, u, adamicAdarWeight));
  },
};
