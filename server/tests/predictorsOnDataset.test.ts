import { describe, expect, it } from 'vitest';
import { loadDataset } from '../src/graph/load.ts';
import { commonNeighborsOf } from '../src/graph/statistics.ts';
import { formulaPredictors } from '../src/predictors/index.ts';
import { at } from './toyGraph.ts';

const { graph } = loadDataset();
const hub = at(graph, 21012);

// Le chercheur au plus grand degré, puis des sommets répartis sur tout le graphe.
const sample = [hub, ...Array.from({ length: 11 }, (_, i) => (i * 379) % graph.vertexCount)];

describe.each(formulaPredictors)('$name sur ca-GrQc', (predictor) => {
  it('est symétrique et nul sur la diagonale', () => {
    const rows = sample.map((u) => predictor.scoreFrom(graph, u));
    sample.forEach((u, i) => {
      expect(rows[i][u]).toBe(0);
      sample.forEach((v, j) => {
        const difference = Math.abs(rows[i][v] - rows[j][u]);
        expect(difference).toBeLessThanOrEqual(1e-9 * Math.max(rows[i][v], rows[j][u]));
      });
    });
  });

  it("reste fini quand on cache le seul lien d'un chercheur", () => {
    const leaf = graph.neighbors.findIndex((list) => list.length === 1);
    const [onlyNeighbor] = graph.neighbors[leaf];
    const reduced = graph.withoutEdge(leaf, onlyNeighbor);

    for (const source of [leaf, onlyNeighbor]) {
      const scores = predictor.scoreFrom(reduced, source);
      expect(scores.every((score) => Number.isFinite(score) && score >= 0)).toBe(true);
    }
    // Isolé, ce chercheur n'a plus aucun lien avec le reste du graphe.
    expect(predictor.scoreFrom(reduced, leaf).every((score) => score === 0)).toBe(true);
    expect(graph.hasEdge(leaf, onlyNeighbor)).toBe(true);
  });
});

describe('scores de voisinage sur ca-GrQc', () => {
  it('coïncident avec la définition, paire par paire', () => {
    const definitions: Record<string, (u: number, v: number, common: number[]) => number> = {
      cn: (_u, _v, common) => common.length,
      jaccard: (u, v, common) =>
        common.length / new Set([...graph.neighbors[u], ...graph.neighbors[v]]).size,
      aa: (_u, _v, common) => common.reduce((sum, w) => sum + 1 / Math.log(graph.degree(w)), 0),
      ra: (_u, _v, common) => common.reduce((sum, w) => sum + 1 / graph.degree(w), 0),
    };

    for (const predictor of formulaPredictors) {
      const definition = definitions[predictor.id];
      if (!definition) continue;
      const scores = predictor.scoreFrom(graph, hub);
      let largestGap = 0;
      for (let v = 0; v < graph.vertexCount; v++) {
        if (v === hub) continue;
        const expected = definition(hub, v, commonNeighborsOf(graph, hub, v));
        largestGap = Math.max(largestGap, Math.abs(scores[v] - expected));
      }
      expect(largestGap).toBeLessThan(1e-12);
    }
  });
});
