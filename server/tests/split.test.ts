import { describe, expect, it } from 'vitest';
import { createRandom, randomInteger, sample } from '../src/evaluation/random.ts';
import { createSplit, unlinkedPairsAtDistanceTwo, type Pair } from '../src/evaluation/split.ts';
import type { Graph } from '../src/graph/graph.ts';
import { loadDataset } from '../src/graph/load.ts';
import { commonNeighborsOf } from '../src/graph/statistics.ts';
import { at, toyGraph } from './toyGraph.ts';

const key = ([u, v]: Pair) => `${u}-${v}`;
const keys = (pairs: Iterable<Pair>) => new Set([...pairs].map(key));

describe('tirages aléatoires', () => {
  it('redonne la même suite pour la même graine', () => {
    const a = createRandom(7);
    const b = createRandom(7);
    const c = createRandom(8);
    const first = Array.from({ length: 50 }, () => a());
    expect(Array.from({ length: 50 }, () => b())).toEqual(first);
    expect(Array.from({ length: 50 }, () => c())).not.toEqual(first);
  });

  it('tire uniformément', () => {
    const random = createRandom(1);
    const counts = new Array<number>(10).fill(0);
    for (let i = 0; i < 100_000; i++) counts[randomInteger(random, 10)]++;
    // Écart-type attendu : 95 par case. On accepte 5 écarts-types.
    for (const count of counts) expect(Math.abs(count - 10_000)).toBeLessThan(475);
  });

  it('donne à chaque élément la même chance, sans remise', () => {
    const random = createRandom(2);
    const counts = new Array<number>(5).fill(0);
    for (let i = 0; i < 20_000; i++) {
      const drawn = sample([0, 1, 2, 3, 4], 2, random);
      expect(new Set(drawn).size).toBe(2);
      for (const item of drawn) counts[item]++;
    }
    // 2 chances sur 5, soit 8 000 en moyenne ; écart-type 69.
    for (const count of counts) expect(Math.abs(count - 8_000)).toBeLessThan(345);
  });

  it('refuse de tirer plus d’éléments qu’il n’y en a', () => {
    expect(() => sample([1, 2], 3, createRandom(1))).toThrow(/Impossible/);
  });
});

describe('paires à distance 2', () => {
  it('sont 1-4, 2-5 et 3-5 dans le petit graphe', () => {
    const pairs = unlinkedPairsAtDistanceTwo(toyGraph, toyGraph);
    const ids = pairs.map(([u, v]) => `${toyGraph.ids[u]}-${toyGraph.ids[v]}`);
    expect(ids.sort()).toEqual(['1-4', '2-5', '3-5']);
  });

  it('écartent un lien caché, relié dans le graphe de référence', () => {
    // Sans l'arête 2-3, les sommets 2 et 3 sont à distance 2 : ce n'est pas un négatif.
    const observed = toyGraph.withoutEdge(at(toyGraph, 2), at(toyGraph, 3));
    const hidden = `${at(toyGraph, 2)}-${at(toyGraph, 3)}`;
    expect(keys(unlinkedPairsAtDistanceTwo(observed, toyGraph))).not.toContain(hidden);
    expect(keys(unlinkedPairsAtDistanceTwo(observed, observed))).toContain(hidden);
  });
});

describe.each([1, 2, 3, 4, 5])('découpage de ca-GrQc, graine %i', (seed) => {
  const { graph } = loadDataset();
  const { test, training } = createSplit(graph, seed);
  const observed = test.remaining;

  it('cache 10 % des arêtes à chaque niveau', () => {
    expect(test.hiddenLinks).toHaveLength(1_342);
    expect(observed.edgeCount).toBe(13_422 - 1_342);
    expect(training.hiddenLinks).toHaveLength(1_208);
    expect(training.remaining.edgeCount).toBe(13_422 - 1_342 - 1_208);
  });

  it.each([
    ['test', graph, test],
    ['apprentissage', observed, training],
  ] as const)('sépare les arêtes sans perte ni doublon : %s', (_name, source: Graph, split) => {
    const hidden = keys(split.hiddenLinks);
    const kept = keys(split.remaining.edges());
    expect(hidden.size).toBe(split.hiddenLinks.length);
    expect([...hidden].filter((pair) => kept.has(pair))).toEqual([]);
    expect(new Set([...hidden, ...kept])).toEqual(keys(source.edges()));
    expect(split.remaining.ids).toEqual(graph.ids);
  });

  it.each([
    ['test', graph, test],
    ['apprentissage', observed, training],
  ] as const)('tire des négatifs distincts et non reliés : %s', (_name, reference: Graph, split) => {
    for (const negatives of [split.easyNegatives, split.hardNegatives]) {
      expect(negatives).toHaveLength(split.hiddenLinks.length);
      expect(keys(negatives).size).toBe(negatives.length);
      expect(negatives.every(([u, v]) => u < v && !reference.hasEdge(u, v))).toBe(true);
    }
  });

  it('donne au moins un voisin commun aux négatifs difficiles', () => {
    for (const split of [test, training]) {
      const withoutCommon = split.hardNegatives.filter(
        ([u, v]) => commonNeighborsOf(split.remaining, u, v).length === 0,
      );
      expect(withoutCommon).toEqual([]);
    }
  });

  it("ne laisse aucun lien de test dans l'apprentissage", () => {
    const testLinks = keys(test.hiddenLinks);
    const known = [...observed.edges(), ...training.remaining.edges(), ...training.hiddenLinks];
    expect(known.filter((pair) => testLinks.has(key(pair)))).toEqual([]);
  });

  it('est reproductible', () => {
    const again = createSplit(graph, seed);
    expect(again.test.hiddenLinks).toEqual(test.hiddenLinks);
    expect(again.training.hardNegatives).toEqual(training.hardNegatives);
    expect(createSplit(graph, seed + 100).test.hiddenLinks).not.toEqual(test.hiddenLinks);
  });
});
