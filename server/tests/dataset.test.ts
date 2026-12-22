import { describe, expect, it } from 'vitest';
import { connectedComponents } from '../src/graph/components.ts';
import { loadDataset } from '../src/graph/load.ts';
import { largestEigenvalue } from '../src/graph/spectral.ts';
import { degreeStatistics, diameter, triangleStatistics } from '../src/graph/statistics.ts';

/** Valeurs de contrôle de la section 4 du cahier des charges. */
describe('ca-GrQc', () => {
  const { raw, fullGraph, graph } = loadDataset();

  it('contient 28 980 lignes de données, dont 12 boucles', () => {
    expect(raw.lineCount).toBe(28_980);
    expect(raw.loopCount).toBe(12);
  });

  it('graphe complet : 5 242 sommets, 14 484 arêtes, 355 composantes', () => {
    expect(fullGraph.vertexCount).toBe(5_242);
    expect(fullGraph.edgeCount).toBe(14_484);
    expect(connectedComponents(fullGraph)).toHaveLength(355);
  });

  it('plus grande composante : 4 158 sommets, 13 422 arêtes', () => {
    expect(graph.vertexCount).toBe(4_158);
    expect(graph.edgeCount).toBe(13_422);
    expect(connectedComponents(graph)).toHaveLength(1);
  });

  it('degré moyen 6,456, médian 3, maximum 81 pour le chercheur 21012', () => {
    const degrees = degreeStatistics(graph);
    expect(degrees.mean).toBeCloseTo(6.456, 3);
    expect(degrees.median).toBe(3);
    expect(degrees.max).toBe(81);
    expect(degrees.maxId).toBe(21012);
  });

  it('47 779 triangles, clustering moyen 0,5569, transitivité 0,6289', () => {
    const triangles = triangleStatistics(graph);
    expect(triangles.triangleCount).toBe(47_779);
    expect(triangles.averageClustering).toBeCloseTo(0.5569, 4);
    expect(triangles.transitivity).toBeCloseTo(0.6289, 4);
  });

  it('90,7 % des arêtes ont des extrémités avec un voisin commun', () => {
    expect(triangleStatistics(graph).edgesWithCommonNeighbor).toBeCloseTo(0.907, 3);
  });

  it('plus grande valeur propre λ₁ = 45,617', () => {
    expect(largestEigenvalue(graph)).toBeCloseTo(45.617, 3);
  });

  it('diamètre 17', () => {
    expect(diameter(graph)).toBe(17);
  });
});
