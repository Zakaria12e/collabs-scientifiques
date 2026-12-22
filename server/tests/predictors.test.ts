import { describe, expect, it } from 'vitest';
import type { Graph } from '../src/graph/graph.ts';
import { formulaPredictors, type MethodId } from '../src/predictors/index.ts';
import { randomWalkFrom } from '../src/predictors/personalizedPageRank.ts';
import { at, toyGraph } from './toyGraph.ts';

function scoresFrom(method: MethodId, graph: Graph, u: number): Float64Array {
  const predictor = formulaPredictors.find(({ id }) => id === method);
  if (!predictor) throw new Error(`Méthode ${method} absente.`);
  return predictor.scoreFrom(graph, u);
}

describe('paire (1, 4) du petit graphe', () => {
  const u = at(toyGraph, 1);
  const v = at(toyGraph, 4);

  it.each<[MethodId, number]>([
    ['cn', 2],
    ['jaccard', 0.6667],
    ['aa', 1.8205],
    ['ra', 0.6667],
    ['pa', 6],
  ])('%s = %d', (method, expected) => {
    expect(scoresFrom(method, toyGraph, u)[v]).toBeCloseTo(expected, 4);
  });
});

/** Matrice d'adjacence dense : réservée à la vérification sur le petit graphe. */
function denseAdjacency(graph: Graph): number[][] {
  return Array.from({ length: graph.vertexCount }, (_, i) =>
    Array.from({ length: graph.vertexCount }, (_, j) => (graph.hasEdge(i, j) ? 1 : 0)),
  );
}

function multiply(a: number[][], b: number[][]): number[][] {
  return a.map((row) => b[0].map((_, j) => row.reduce((sum, value, k) => sum + value * b[k][j], 0)));
}

describe('Katz', () => {
  it('coïncide avec la somme des puissances de la matrice dense', () => {
    const n = toyGraph.vertexCount;
    const adjacency = denseAdjacency(toyGraph);

    // λ₁ est recalculé ici par une autre voie : ‖Aˡ⁺¹·1‖ / ‖Aˡ·1‖ pour l grand.
    let vector = new Array<number>(n).fill(1);
    let lambda = 0;
    for (let i = 0; i < 500; i++) {
      const next = adjacency.map((row) => row.reduce((sum, value, k) => sum + value * vector[k], 0));
      lambda = Math.hypot(...next) / Math.hypot(...vector);
      vector = next.map((value) => value / Math.hypot(...next));
    }
    const beta = 0.5 / lambda;

    const expected = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    let power = adjacency;
    for (let length = 1; length <= 8; length++) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) expected[i][j] += beta ** length * power[i][j];
      }
      power = multiply(power, adjacency);
    }

    for (let u = 0; u < n; u++) {
      const scores = scoresFrom('katz', toyGraph, u);
      for (let v = 0; v < n; v++) {
        expect(scores[v]).toBeCloseTo(u === v ? 0 : expected[u][v], 10);
      }
    }
  });
});

describe('PageRank personnalisé', () => {
  it('donne une distribution de probabilité', () => {
    const total = randomWalkFrom(toyGraph, 0).reduce((sum, p) => sum + p, 0);
    expect(total).toBeCloseTo(1, 10);
  });

  it("vérifie l'équation π(v) = 0,15·[v = u] + 0,85·Σ π(w) / k(w)", () => {
    // Cette équation n'a qu'une solution : la vérifier suffit à valider πᵤ.
    const adjacency = denseAdjacency(toyGraph);
    const degrees = adjacency.map((row) => row.reduce((sum, value) => sum + value, 0));
    for (let u = 0; u < toyGraph.vertexCount; u++) {
      const walk = randomWalkFrom(toyGraph, u);
      for (let v = 0; v < toyGraph.vertexCount; v++) {
        const incoming = adjacency.reduce((sum, row, w) => sum + (row[v] * walk[w]) / degrees[w], 0);
        expect(walk[v]).toBeCloseTo((v === u ? 0.15 : 0) + 0.85 * incoming, 10);
      }
    }
  });

  it('coïncide avec deux marches séparées, πᵤ(v) + πᵥ(u)', () => {
    const walks = Array.from({ length: toyGraph.vertexCount }, (_, u) => randomWalkFrom(toyGraph, u));
    for (let u = 0; u < toyGraph.vertexCount; u++) {
      const scores = scoresFrom('ppr', toyGraph, u);
      for (let v = 0; v < toyGraph.vertexCount; v++) {
        expect(scores[v]).toBeCloseTo(u === v ? 0 : walks[u][v] + walks[v][u], 10);
      }
    }
  });
});
