import type { Graph } from '../graph/graph.ts';
import { keepCandidates } from '../predictors/candidates.ts';
import { predictors, type MethodId } from '../predictors/index.ts';
import { sumOverCommonNeighbors } from '../predictors/neighborhood.ts';

export type EvaluatedId = MethodId | 'random';

export interface EvaluatedMethod {
  readonly id: EvaluatedId;
  readonly name: string;
  scoreFrom(graph: Graph, u: number): Float64Array;
}

/**
 * Référence : 10 voisins de voisins tirés au hasard.
 *
 * Tous reçoivent le même score. Le départage des ex æquo, qui est aléatoire,
 * fait alors le tirage. Une méthode utile doit faire mieux.
 */
const randomReference: EvaluatedMethod = {
  id: 'random',
  name: 'Référence au hasard',
  scoreFrom(graph, u) {
    const scores = sumOverCommonNeighbors(graph, u, () => 1).map((common) => (common > 0 ? 1 : 0));
    return keepCandidates(graph, u, scores);
  },
};

/** Les 7 méthodes, puis la référence. */
export const evaluatedMethods: readonly EvaluatedMethod[] = [...predictors, randomReference];
