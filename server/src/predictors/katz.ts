import type { Graph } from '../graph/graph.ts';
import { largestEigenvalue, multiplyByAdjacency } from '../graph/spectral.ts';
import { keepCandidates } from './candidates.ts';
import type { Predictor } from './predictor.ts';

/** Longueur maximale des marches comptées. */
export const MAX_LENGTH = 8;

/** β = 0,5 / λ₁. La somme infinie convergerait pour tout β < 1 / λ₁. */
const DAMPING = 0.5;

/** β, avec le λ₁ du graphe de l'année T, jamais celui du graphe final. */
export function attenuation(graph: Graph): number {
  return DAMPING / largestEigenvalue(graph);
}

/** Les marches de longueur 0 : une seule, qui reste en u. */
export function startWalks(graph: Graph, u: number): Float64Array {
  const walks = new Float64Array(graph.vertexCount);
  walks[u] = 1;
  return walks;
}

/**
 * Allonge toutes les marches d'un pas, et multiplie leur nombre par `weight`.
 *
 * Avec un poids de 1, on obtient après l tours le nombre de marches de longueur
 * l, soit (Aˡ)ᵤᵥ. Avec β, on obtient directement βˡ (Aˡ)ᵤᵥ.
 */
export function extendWalks(graph: Graph, walks: Float64Array, weight: number): Float64Array {
  const longer = multiplyByAdjacency(graph, walks);
  for (let v = 0; v < longer.length; v++) longer[v] *= weight;
  return longer;
}

/**
 * Katz : s(u, v) = Σ βˡ (Aˡ)ᵤᵥ, pour l de 1 à 8.
 *
 * (Aˡ)ᵤᵥ est le nombre de marches de longueur l entre u et v. Une marche peut
 * repasser par le même sommet, contrairement à un chemin. On n'a besoin que de
 * la ligne u de Aˡ : on part de u, et on multiplie l fois par A.
 */
export const katz: Predictor = {
  id: 'katz',
  name: 'Katz',
  notion: 'Marches',
  scoreFrom(graph, u) {
    const scores = new Float64Array(graph.vertexCount);
    const beta = attenuation(graph);
    let walks = startWalks(graph, u);
    for (let length = 1; length <= MAX_LENGTH; length++) {
      walks = extendWalks(graph, walks, beta);
      for (let v = 0; v < scores.length; v++) scores[v] += walks[v];
    }
    return keepCandidates(graph, u, scores);
  },
};
