import { largestEigenvalue, multiplyByAdjacency } from '../graph/spectral.ts';
import { keepCandidates } from './candidates.ts';
import type { Predictor } from './predictor.ts';

/** Longueur maximale des chemins comptés. */
const MAX_LENGTH = 8;

/** β = 0,5 / λ₁. La somme infinie convergerait pour tout β < 1 / λ₁. */
const DAMPING = 0.5;

/**
 * Katz : s(u, v) = Σ βˡ (Aˡ)ᵤᵥ, pour l de 1 à 8.
 *
 * (Aˡ)ᵤᵥ est le nombre de chemins de longueur l entre u et v. On n'a besoin que
 * de la ligne u de Aˡ : on part du vecteur qui vaut 1 en u et 0 ailleurs, et on
 * le multiplie l fois par A.
 */
export const katz: Predictor = {
  id: 'katz',
  name: 'Katz',
  notion: 'Chemins',
  scoreFrom(graph, u) {
    const n = graph.vertexCount;
    const scores = new Float64Array(n);
    // λ₁ est celui du graphe de l'année T, jamais celui du graphe final.
    const beta = DAMPING / largestEigenvalue(graph);

    let paths: Float64Array = new Float64Array(n);
    paths[u] = 1;
    for (let length = 1; length <= MAX_LENGTH; length++) {
      // Après ce tour, paths[v] vaut βˡ (Aˡ)ᵤᵥ.
      paths = multiplyByAdjacency(graph, paths);
      for (let v = 0; v < n; v++) {
        paths[v] *= beta;
        scores[v] += paths[v];
      }
    }
    return keepCandidates(graph, u, scores);
  },
};
