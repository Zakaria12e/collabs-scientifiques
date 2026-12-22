import { Graph, type Pair } from '../graph/graph.ts';
import { reorderDepthFirst } from '../graph/reorder.ts';
import { largestEigenvalue, rememberEigenvalue } from '../graph/spectral.ts';
import { topPredictions } from '../predictors/ranking.ts';
import { evaluatedMethods, type EvaluatedId, type EvaluatedMethod } from './methods.ts';
import { PREDICTION_COUNT } from './protocol.ts';

/**
 * Les calculs longs, découpés pour être répartis entre plusieurs cœurs.
 *
 * Une tâche ne contient que le graphe de l'année T. Elle ne sait rien de
 * l'avenir : c'est le programme principal qui juge ensuite les réponses.
 */
export type Task =
  | { kind: 'eigenvalue'; graph: SharedGraph }
  | {
      kind: 'predictions';
      graph: SharedGraph;
      eigenvalue: number;
      authors: number[];
      /** Toutes les méthodes si ce champ est absent. */
      methodIds?: EvaluatedId[];
    }
  | { kind: 'pairScores'; graph: SharedGraph; eigenvalue: number; pairs: Pair[] };

/** Un graphe renuméroté, dans une mémoire commune à tous les cœurs. */
export interface SharedGraph {
  offsets: Int32Array;
  targets: Int32Array;
  /** positions[u] : le numéro de l'auteur u dans ce graphe. */
  positions: Int32Array;
}

export function shareGraph(original: Graph): SharedGraph {
  const { graph, positions } = reorderDepthFirst(original);
  const share = (values: Int32Array) => {
    const shared = new Int32Array(new SharedArrayBuffer(values.byteLength));
    shared.set(values);
    return shared;
  };
  return {
    offsets: share(graph.offsets),
    targets: share(graph.targets),
    positions: share(positions),
  };
}

/**
 * - `eigenvalue` : [[[λ₁]]]
 * - `predictions` : pour chaque méthode, pour chaque auteur, ses prédictions
 * - `pairScores` : pour chaque méthode, pour chaque paire, [score]
 */
export type TaskResult = number[][][];

export function runTask(task: Task): TaskResult {
  const { offsets, targets, positions } = task.graph;
  const graph = new Graph(offsets, targets);
  if (task.kind === 'eigenvalue') return [[[largestEigenvalue(graph)]]];

  rememberEigenvalue(graph, task.eigenvalue);
  if (task.kind === 'predictions') {
    const { methodIds } = task;
    const methods = evaluatedMethods.filter(({ id }) => !methodIds || methodIds.includes(id));
    return methods.map((method) =>
      task.authors.map((u) =>
        topPredictions(scoresByAuthor(method, graph, positions, u), u, PREDICTION_COUNT).map(
          ({ author }) => author,
        ),
      ),
    );
  }
  return evaluatedMethods.map((method) =>
    task.pairs.map(([u, v]) => [method.scoreFrom(graph, positions[u])[positions[v]]]),
  );
}

/**
 * Scores de l'auteur u, rangés selon les numéros d'origine. Le départage des ex
 * æquo dépend de ces numéros : il est ainsi le même que dans l'application.
 */
function scoresByAuthor(
  method: EvaluatedMethod,
  graph: Graph,
  positions: Int32Array,
  u: number,
): Float64Array {
  const scores = method.scoreFrom(graph, positions[u]);
  const byAuthor = new Float64Array(scores.length);
  for (let v = 0; v < byAuthor.length; v++) byAuthor[v] = scores[positions[v]];
  return byAuthor;
}
