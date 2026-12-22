import { Graph } from './graph.ts';

/**
 * Le petit graphe à 5 sommets de la page Méthodes, qui sert aussi de référence
 * aux tests. Les sommets portent leurs numéros, de 1 à 5. Le sommet 0 est absent.
 */
export const toyGraph = Graph.fromPairs(6, [1, 1, 2, 2, 3, 4], [2, 3, 3, 4, 4, 5]);
