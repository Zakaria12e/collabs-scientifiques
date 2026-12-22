import { bfsDistances } from './components.ts';
import type { Graph } from './graph.ts';

export interface DegreeStatistics {
  mean: number;
  median: number;
  max: number;
  /** Identifiant d'origine du sommet de plus grand degré. */
  maxId: number;
}

export function degreeStatistics(graph: Graph): DegreeStatistics {
  const n = graph.vertexCount;
  const degrees = Int32Array.from(graph.neighbors, (list) => list.length);

  let hub = 0;
  for (let u = 1; u < n; u++) {
    if (degrees[u] > degrees[hub]) hub = u;
  }

  const sorted = degrees.slice().sort();
  const middle = n >> 1;
  const median = n % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;

  return {
    mean: (2 * graph.edgeCount) / n,
    median,
    max: degrees[hub],
    maxId: graph.ids[hub],
  };
}

/** Γ(u) ∩ Γ(v), obtenu en fusionnant les deux listes triées. */
export function commonNeighborsOf(graph: Graph, u: number, v: number): number[] {
  const a = graph.neighbors[u];
  const b = graph.neighbors[v];
  const common: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      common.push(a[i]);
      i++;
      j++;
    } else if (a[i] < b[j]) i++;
    else j++;
  }
  return common;
}

export interface TriangleStatistics {
  triangleCount: number;
  /** Moyenne des coefficients de clustering locaux. */
  averageClustering: number;
  /** 3 × nombre de triangles / nombre de chemins de longueur 2. */
  transitivity: number;
  /** Part des arêtes dont les extrémités ont au moins un voisin commun. */
  edgesWithCommonNeighbor: number;
}

export function triangleStatistics(graph: Graph): TriangleStatistics {
  const n = graph.vertexCount;
  const trianglesAt = new Float64Array(n);
  let triangleCount = 0;
  let edgesInTriangle = 0;

  for (const [u, v] of graph.edges()) {
    const common = commonNeighborsOf(graph, u, v);
    if (common.length > 0) edgesInTriangle++;
    for (const w of common) {
      // u < v < w : chaque triangle est compté une seule fois.
      if (w < v) continue;
      triangleCount++;
      trianglesAt[u]++;
      trianglesAt[v]++;
      trianglesAt[w]++;
    }
  }

  let clusteringSum = 0;
  let pathCount = 0;
  for (let u = 0; u < n; u++) {
    const k = graph.degree(u);
    // Un sommet de degré 0 ou 1 a un coefficient nul, par convention.
    if (k < 2) continue;
    const neighborPairs = (k * (k - 1)) / 2;
    clusteringSum += trianglesAt[u] / neighborPairs;
    pathCount += neighborPairs;
  }

  return {
    triangleCount,
    averageClustering: clusteringSum / n,
    transitivity: pathCount === 0 ? 0 : (3 * triangleCount) / pathCount,
    edgesWithCommonNeighbor: graph.edgeCount === 0 ? 0 : edgesInTriangle / graph.edgeCount,
  };
}

/** Plus grande distance entre deux sommets : un parcours en largeur par sommet. */
export function diameter(graph: Graph): number {
  let longest = 0;
  for (let source = 0; source < graph.vertexCount; source++) {
    for (const distance of bfsDistances(graph, source)) {
      if (distance === -1) throw new Error("Le diamètre n'existe que pour un graphe connexe.");
      if (distance > longest) longest = distance;
    }
  }
  return longest;
}
