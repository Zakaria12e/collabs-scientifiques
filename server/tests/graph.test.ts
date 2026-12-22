import { describe, expect, it } from 'vitest';
import { futureCollaborations } from '../src/evaluation/future.ts';
import { componentSizes } from '../src/graph/components.ts';
import { Graph } from '../src/graph/graph.ts';
import { parseCollaborations } from '../src/graph/history.ts';
import { reorderDepthFirst } from '../src/graph/reorder.ts';
import { largestEigenvalue } from '../src/graph/spectral.ts';
import { graphStatistics } from '../src/graph/statistics.ts';
import { toyGraph } from './toyGraph.ts';

describe('graphe', () => {
  it('range les voisins par numéro croissant', () => {
    expect([...toyGraph.neighborsOf(2)]).toEqual([1, 3, 4]);
    expect([...toyGraph.neighborsOf(4)]).toEqual([2, 3, 5]);
    expect(toyGraph.edgeCount).toBe(6);
  });

  it('retire les boucles et fusionne les répétitions, dans les deux sens', () => {
    const graph = Graph.fromPairs(4, [3, 1, 1, 3, 2, 1], [1, 3, 3, 2, 2, 0]);
    expect([0, 1, 2, 3].map((u) => [...graph.neighborsOf(u)])).toEqual([[1], [0, 3], [3], [1, 2]]);
    expect(graph.edgeCount).toBe(3);
  });

  it('retrouve ses arêtes dans les deux sens', () => {
    expect(toyGraph.hasEdge(4, 5)).toBe(true);
    expect(toyGraph.hasEdge(5, 4)).toBe(true);
    expect(toyGraph.hasEdge(1, 4)).toBe(false);
    expect(toyGraph.hasEdge(0, 1)).toBe(false);
  });

  it('trouve les voisins communs', () => {
    expect(toyGraph.commonNeighbors(1, 4)).toEqual([2, 3]);
    expect(toyGraph.commonNeighbors(1, 5)).toEqual([]);
  });

  it('distingue un auteur absent', () => {
    expect(toyGraph.isPresent(0)).toBe(false);
    expect(toyGraph.isPresent(5)).toBe(true);
  });
});

describe('statistiques', () => {
  it('ne comptent pas les auteurs absents', () => {
    // Deux morceaux, 1-2-3 et 5-6. Les sommets 0 et 4 sont absents.
    const graph = Graph.fromPairs(7, [1, 2, 5], [2, 3, 6]);
    expect(componentSizes(graph)).toEqual([3, 2]);
    expect(graphStatistics(graph)).toEqual({
      authorCount: 5,
      edgeCount: 3,
      meanDegree: 6 / 5,
      medianDegree: 1,
      maxDegree: 2,
      componentCount: 2,
      largestComponent: 3,
    });
  });
});

describe('plus grande valeur propre', () => {
  it('vaut n - 1 pour un graphe complet', () => {
    expect(largestEigenvalue(Graph.fromPairs(4, [0, 0, 0, 1, 1, 2], [1, 2, 3, 2, 3, 3]))).toBeCloseTo(3, 9);
  });

  it('converge aussi sur un graphe biparti : √4 pour une étoile à 4 branches', () => {
    expect(largestEigenvalue(Graph.fromPairs(5, [0, 0, 0, 0], [1, 2, 3, 4]))).toBeCloseTo(2, 9);
  });
});

describe('historique', () => {
  const history = parseCollaborations(
    ['auteur1,auteur2,annee,articles', '0,1,2000,2', '1,2,2001,1', '0,1,2002,1', '2,3,2002,1', '0,2,2003,4', ''].join('\r\n'),
  );

  it("s'arrête à l'année demandée, incluse", () => {
    expect(history.authorCount).toBe(4);
    expect([1999, 2000, 2001, 2002, 2003].map((year) => history.graphAtYear(year).edgeCount)).toEqual([0, 1, 2, 3, 4]);
    expect(history.graphAtYear(2001).isPresent(3)).toBe(false);
    expect(history.graphAtYear(2002).isPresent(3)).toBe(true);
  });

  it('sépare les nouvelles collaborations de celles qui continuent', () => {
    // De 2001, on voit 0-1 (déjà connue), 2-3 et 0-2 (nouvelles).
    expect(futureCollaborations(history, 2001)).toEqual({ activePairCount: 3, newPairs: [[2, 3], [0, 2]] });
    // De 2000, 2003 est trop loin.
    expect(futureCollaborations(history, 2000).newPairs).toEqual([[1, 2], [2, 3]]);
  });

  it('refuse un fichier incorrect', () => {
    const header = 'auteur1,auteur2,annee,articles\n';
    expect(() => parseCollaborations('a,b\n1,2')).toThrow(/En-tête/);
    expect(() => parseCollaborations(`${header}1,2,2000`)).toThrow(/Ligne 2 illisible/);
    expect(() => parseCollaborations(`${header}1,x,2000,1`)).toThrow(/Ligne 2 illisible/);
    expect(() => parseCollaborations(`${header}1,2,2001,1\n1,2,2000,1`)).toThrow(/triées/);
  });
});

describe('renumérotation', () => {
  it('garde exactement les mêmes arêtes', () => {
    const original = Graph.fromPairs(8, [1, 1, 2, 2, 3, 4, 6], [2, 3, 3, 4, 4, 5, 7]);
    const { graph, positions } = reorderDepthFirst(original);
    expect([...positions].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(graph.edgeCount).toBe(original.edgeCount);
    for (let u = 0; u < 8; u++) {
      for (let v = 0; v < 8; v++) {
        expect(graph.hasEdge(positions[u], positions[v])).toBe(original.hasEdge(u, v));
      }
    }
  });
});
