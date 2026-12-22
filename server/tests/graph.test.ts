import { describe, expect, it } from 'vitest';
import { connectedComponents, largestComponent } from '../src/graph/components.ts';
import { Graph } from '../src/graph/graph.ts';
import { parseEdgeList } from '../src/graph/load.ts';
import { largestEigenvalue } from '../src/graph/spectral.ts';
import { commonNeighborsOf, diameter, triangleStatistics } from '../src/graph/statistics.ts';
import { at, toyGraph } from './toyGraph.ts';

describe('lecture du fichier', () => {
  const raw = parseEdgeList('# commentaire\r\n10\t20\r\n20\t10\r\n30\t30\r\n\r\n');

  it('ignore les commentaires et les lignes vides', () => {
    expect(raw.lineCount).toBe(3);
  });

  it('compte les boucles et garde leur sommet', () => {
    expect(raw.loopCount).toBe(1);
    expect(raw.vertexIds).toEqual(new Set([10, 20, 30]));
  });

  it("fusionne les deux sens d'une arête", () => {
    const graph = Graph.fromEdges(raw.vertexIds, raw.edges);
    expect(graph.vertexCount).toBe(3);
    expect(graph.edgeCount).toBe(1);
  });

  it('refuse une ligne illisible', () => {
    expect(() => parseEdgeList('10\tabc')).toThrow(/illisible/);
    expect(() => parseEdgeList('10')).toThrow(/illisible/);
  });
});

describe('graphe', () => {
  it('trie les sommets et leurs voisins', () => {
    const graph = Graph.fromEdges([100, 9, 20], [[100, 9], [100, 20]]);
    expect([...graph.ids]).toEqual([9, 20, 100]);
    expect([...graph.neighbors[at(graph, 100)]]).toEqual([0, 1]);
  });

  it('retire les boucles', () => {
    expect(Graph.fromEdges([1, 2], [[1, 1], [1, 2]]).edgeCount).toBe(1);
  });

  it('retrouve ses arêtes dans les deux sens', () => {
    expect(toyGraph.hasEdge(at(toyGraph, 4), at(toyGraph, 5))).toBe(true);
    expect(toyGraph.hasEdge(at(toyGraph, 5), at(toyGraph, 4))).toBe(true);
    expect(toyGraph.hasEdge(at(toyGraph, 1), at(toyGraph, 4))).toBe(false);
    expect([...toyGraph.edges()]).toHaveLength(6);
  });

  it("cache une arête sans toucher au graphe d'origine", () => {
    const a = at(toyGraph, 2);
    const b = at(toyGraph, 3);
    const reduced = toyGraph.withoutEdge(a, b);

    expect(reduced.hasEdge(a, b)).toBe(false);
    expect(reduced.hasEdge(b, a)).toBe(false);
    expect(reduced.edgeCount).toBe(5);
    expect(toyGraph.hasEdge(a, b)).toBe(true);
    expect(toyGraph.hasEdge(b, a)).toBe(true);
    expect(toyGraph.edgeCount).toBe(6);
  });

  it("refuse de cacher une arête qui n'existe pas", () => {
    expect(() => toyGraph.withoutEdge(at(toyGraph, 1), at(toyGraph, 4))).toThrow(/pas reliés/);
  });
});

describe('structure', () => {
  const twoParts = Graph.fromEdges([1, 2, 3, 4, 5, 6], [[1, 2], [4, 5], [5, 6]]);

  it('sépare les composantes connexes', () => {
    expect(connectedComponents(twoParts).map((c) => c.length).sort()).toEqual([1, 2, 3]);
  });

  it("garde la plus grande composante et les identifiants d'origine", () => {
    const largest = largestComponent(twoParts);
    expect([...largest.ids]).toEqual([4, 5, 6]);
    expect(largest.edgeCount).toBe(2);
  });

  it('trouve les voisins communs', () => {
    const common = commonNeighborsOf(toyGraph, at(toyGraph, 1), at(toyGraph, 4));
    expect(common.map((w) => toyGraph.ids[w])).toEqual([2, 3]);
  });

  it('mesure le petit graphe', () => {
    // Triangles 1-2-3 et 2-3-4. Clustering : 1, 2/3, 2/3, 1/3, 0. Chemins de longueur 2 : 10.
    const triangles = triangleStatistics(toyGraph);
    expect(triangles.triangleCount).toBe(2);
    expect(triangles.averageClustering).toBeCloseTo((1 + 2 / 3 + 2 / 3 + 1 / 3) / 5, 12);
    expect(triangles.transitivity).toBeCloseTo(6 / 10, 12);
    expect(triangles.edgesWithCommonNeighbor).toBeCloseTo(5 / 6, 12);
    expect(diameter(toyGraph)).toBe(3);
  });

  it('refuse le diamètre d’un graphe non connexe', () => {
    expect(() => diameter(twoParts)).toThrow(/connexe/);
  });
});

describe('plus grande valeur propre', () => {
  it('vaut n - 1 pour un graphe complet', () => {
    const complete = Graph.fromEdges([1, 2, 3, 4], [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]]);
    expect(largestEigenvalue(complete)).toBeCloseTo(3, 9);
  });

  it('converge aussi sur un graphe biparti : √4 pour une étoile à 4 branches', () => {
    const star = Graph.fromEdges([0, 1, 2, 3, 4], [[0, 1], [0, 2], [0, 3], [0, 4]]);
    expect(largestEigenvalue(star)).toBeCloseTo(2, 9);
  });
});
