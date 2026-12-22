import { componentSizes } from './components.ts';
import type { Graph } from './graph.ts';

export interface GraphStatistics {
  /** Auteurs présents, c'est-à-dire ayant au moins un collaborateur. */
  authorCount: number;
  edgeCount: number;
  meanDegree: number;
  medianDegree: number;
  maxDegree: number;
  componentCount: number;
  largestComponent: number;
}

/** Mesures du graphe, sur les seuls auteurs présents. */
export function graphStatistics(graph: Graph): GraphStatistics {
  const degrees = Int32Array.from({ length: graph.vertexCount }, (_, u) => graph.degree(u))
    .filter((degree) => degree > 0)
    .sort();
  const n = degrees.length;
  if (n === 0) throw new Error('Le graphe ne contient aucun auteur.');

  const middle = n >> 1;
  const sizes = componentSizes(graph);
  return {
    authorCount: n,
    edgeCount: graph.edgeCount,
    meanDegree: (2 * graph.edgeCount) / n,
    medianDegree: n % 2 === 1 ? degrees[middle] : (degrees[middle - 1] + degrees[middle]) / 2,
    maxDegree: degrees[n - 1],
    componentCount: sizes.length,
    largestComponent: sizes.reduce((largest, size) => Math.max(largest, size), 0),
  };
}
