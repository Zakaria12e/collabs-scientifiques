import type { Graph } from '../graph/graph.ts';

/** Identifiants courts des méthodes, utilisés aussi dans l'API. */
export type MethodId = 'cn' | 'jaccard' | 'aa' | 'ra' | 'pa' | 'katz' | 'ppr';

/** Une méthode de prédiction de liens. */
export interface Predictor {
  readonly id: MethodId;
  /** Nom affiché. */
  readonly name: string;
  /** Notion de théorie des graphes sur laquelle repose la méthode. */
  readonly notion: 'Voisinage' | 'Degrés' | 'Marches' | 'Marche aléatoire';
  /**
   * Scores s(u, v) de u vers tous les auteurs v.
   *
   * Un candidat est un auteur présent dans le graphe et pas encore relié à u.
   * Tous les autres, u compris, reçoivent `NOT_A_CANDIDATE`.
   *
   * La méthode ne reçoit que le graphe de l'année T : elle ne peut pas voir
   * les collaborations suivantes.
   */
  scoreFrom(graph: Graph, u: number): Float64Array;
}
