import { describe, expect, it } from 'vitest';
import { predictors, type MethodId } from '../src/predictors/index.ts';
import { randomWalkFrom } from '../src/predictors/personalizedPageRank.ts';
import { denseAdjacency, toyGraph } from './toyGraph.ts';

function scoresFrom(method: MethodId, u: number): Float64Array {
  const predictor = predictors.find(({ id }) => id === method);
  if (!predictor) throw new Error(`Méthode ${method} absente.`);
  return predictor.scoreFrom(toyGraph, u);
}

const present = [1, 2, 3, 4, 5];
/** Les paires non reliées du petit graphe, dans les deux sens. */
const candidatePairs = present.flatMap((u) =>
  present.filter((v) => u !== v && !toyGraph.hasEdge(u, v)).map((v) => [u, v] as const),
);

describe('paire (1, 4) du petit graphe', () => {
  it.each<[MethodId, number]>([
    ['cn', 2],
    ['jaccard', 0.6667],
    ['aa', 1.8205],
    ['ra', 0.6667],
    ['pa', 6],
  ])('%s = %d', (method, expected) => {
    expect(scoresFrom(method, 1)[4]).toBeCloseTo(expected, 4);
  });
});

describe.each(predictors)('$name', ({ id }) => {
  it('ne donne un score qu’aux candidats', () => {
    for (const u of present) {
      const candidates = [...scoresFrom(id, u).keys()].filter((v) => scoresFrom(id, u)[v] !== -Infinity);
      // Ni u, ni ses voisins, ni l'auteur 0 qui est absent.
      expect(candidates).toEqual(candidatePairs.filter(([a]) => a === u).map(([, v]) => v));
    }
  });

  it('est symétrique', () => {
    for (const [u, v] of candidatePairs) {
      expect(scoresFrom(id, u)[v]).toBeCloseTo(scoresFrom(id, v)[u], 14);
    }
  });
});

describe('Katz', () => {
  it('coïncide avec la somme des puissances de la matrice dense', () => {
    const adjacency = denseAdjacency(toyGraph);
    const multiply = (a: number[][], b: number[][]) =>
      a.map((row) => b[0].map((_, j) => row.reduce((sum, value, k) => sum + value * b[k][j], 0)));

    // λ₁ est recalculé ici par une autre voie : ‖Aˡ⁺¹·1‖ / ‖Aˡ·1‖ pour l grand.
    let vector = adjacency.map(() => 1);
    let lambda = 0;
    for (let i = 0; i < 500; i++) {
      const next = adjacency.map((row) => row.reduce((sum, value, k) => sum + value * vector[k], 0));
      lambda = Math.hypot(...next) / Math.hypot(...vector);
      vector = next.map((value) => value / Math.hypot(...next));
    }

    const expected = adjacency.map((row) => row.map(() => 0));
    let power = adjacency;
    for (let length = 1; length <= 8; length++) {
      power.forEach((row, i) => row.forEach((count, j) => (expected[i][j] += (0.5 / lambda) ** length * count)));
      power = multiply(power, adjacency);
    }
    for (const [u, v] of candidatePairs) expect(scoresFrom('katz', u)[v]).toBeCloseTo(expected[u][v], 10);
  });
});

describe('PageRank personnalisé', () => {
  it('coïncide avec 25 pas calculés sur la matrice dense', () => {
    const adjacency = denseAdjacency(toyGraph);
    for (const u of present) {
      let expected: number[] = adjacency.map((_, v) => (v === u ? 1 : 0));
      for (let step = 0; step < 25; step++) {
        expected = expected.map((_, v) => {
          const incoming = present.reduce((sum, w) => sum + (adjacency[w][v] * expected[w]) / toyGraph.degree(w), 0);
          return (v === u ? 0.15 : 0) + 0.85 * incoming;
        });
      }
      const walk = randomWalkFrom(toyGraph, u);
      for (const v of present) expect(walk[v]).toBeCloseTo(expected[v], 14);
      expect(walk.reduce((sum, p) => sum + p, 0)).toBeCloseTo(1, 12);
    }
  });

  it('coïncide avec deux marches séparées, πᵤ(v) + πᵥ(u)', () => {
    for (const [u, v] of candidatePairs) {
      const expected = randomWalkFrom(toyGraph, u)[v] + randomWalkFrom(toyGraph, v)[u];
      expect(scoresFrom('ppr', u)[v]).toBeCloseTo(expected, 14);
    }
  });
});
