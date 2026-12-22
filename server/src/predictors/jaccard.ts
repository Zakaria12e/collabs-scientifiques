import { keepCandidates } from './candidates.ts';
import { sumOverCommonNeighbors } from './neighborhood.ts';
import type { Predictor } from './predictor.ts';

/** Jaccard : s(u, v) = |Γ(u) ∩ Γ(v)| / |Γ(u) ∪ Γ(v)|. */
export const jaccard: Predictor = {
  id: 'jaccard',
  name: 'Jaccard',
  notion: 'Voisinage',
  scoreFrom(graph, u) {
    const common = sumOverCommonNeighbors(graph, u, () => 1);
    const scores = new Float64Array(graph.vertexCount);
    for (const w of graph.neighborsOf(u)) {
      for (const v of graph.neighborsOf(w)) {
        // |Γ(u) ∪ Γ(v)| = k(u) + k(v) - |Γ(u) ∩ Γ(v)|
        const union = graph.degree(u) + graph.degree(v) - common[v];
        scores[v] = common[v] / union;
      }
    }
    return keepCandidates(graph, u, scores);
  },
};
