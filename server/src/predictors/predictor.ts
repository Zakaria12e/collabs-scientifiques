import type { Graph } from '../graph/graph.ts';

/** Identifiants courts des méthodes, utilisés aussi dans l'API. */
export type MethodId = 'cn' | 'jaccard' | 'aa' | 'ra' | 'pa' | 'katz' | 'ppr' | 'learned';

/** Une méthode de prédiction de liens. */
export interface Predictor {
  readonly id: MethodId;
  /** Nom affiché. */
  readonly name: string;
  /**
   * Scores s(u, v) de u vers tous les sommets v du graphe.
   *
   * - `u` est un indice, pas un identifiant d'origine ;
   * - s(u, v) = s(v, u) ;
   * - s(u, u) vaut 0 ;
   * - les voisins actuels de u reçoivent aussi un score : c'est au classement
   *   de les écarter.
   */
  scoreFrom(graph: Graph, u: number): Float64Array;
}
