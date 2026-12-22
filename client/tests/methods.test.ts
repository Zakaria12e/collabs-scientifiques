import { largestEigenvalue } from '@engine/graph/spectral';
import { toyGraph } from '@engine/graph/toyGraph';
import { attenuation, extendWalks, startWalks } from '@engine/predictors/katz';
import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { methods } from '../src/api/methods';
import type { MethodId } from '../src/api/types';
import { formulas } from '../src/methods/formulas';
import { number } from '../src/methods/latex';
import { pairs, scoreOf, stepsFor } from '../src/methods/steps';
import { listWalks } from '../src/methods/walks';

describe('valeurs du petit graphe', () => {
  it('λ₁ = 2,64119 et β = 0,18931', () => {
    expect(largestEigenvalue(toyGraph)).toBeCloseTo(2.64119, 5);
    expect(attenuation(toyGraph)).toBeCloseTo(0.18931, 5);
  });

  it.each<[MethodId, number, number, number]>([
    ['cn', 2, 0, 1],
    ['jaccard', 0.6667, 0, 0.3333],
    ['aa', 1.8205, 0, 0.9102],
    ['ra', 0.6667, 0, 0.3333],
    ['pa', 6, 2, 3],
    ['katz', 0.1111, 0.0209, 0.0556],
    ['ppr', 0.3, 0.153, 0.24],
  ])('%s : (1,4) = %d, (1,5) = %d, (2,5) = %d', (method, ...expected) => {
    ([[1, 4], [1, 5], [2, 5]] as const).forEach((pair, i) => expect(scoreOf(method, pair)).toBeCloseTo(expected[i], 4));
  });

  it.each([
    { pair: [1, 4], counts: [2, 2, 12] },
    { pair: [1, 5], counts: [0, 2, 2] },
  ])('marches de longueur 2, 3 et 4 pour $pair : $counts', ({ pair: [u, v], counts }) => {
    expect([2, 3, 4].map((length) => listWalks(toyGraph, u, v, length).length)).toEqual(counts);
  });

  it('dresse autant de marches que le moteur en compte, et de vraies marches', () => {
    for (const u of [1, 2, 3, 4, 5]) {
      let counts = startWalks(toyGraph, u);
      for (let length = 1; length <= 6; length++) {
        counts = extendWalks(toyGraph, counts, 1);
        for (const v of [1, 2, 3, 4, 5]) {
          const walks = listWalks(toyGraph, u, v, length);
          expect(walks).toHaveLength(counts[v]);
          for (const walk of walks) {
            expect(walk).toHaveLength(length + 1);
            expect(walk.slice(1).every((w, i) => toyGraph.hasEdge(walk[i], w))).toBe(true);
          }
        }
      }
    }
  });
});

it('les seules paires non reliées sont (1,4), (1,5), (2,5) et (3,5)', () => {
  expect(pairs).toEqual([[1, 4], [1, 5], [2, 5], [3, 5]]);
});

const cases = methods.flatMap(({ id }) => pairs.map((pair) => ({ id, pair })));

describe.each(cases)('étapes de $id pour $pair', ({ id, pair }) => {
  const steps = stepsFor(id, pair);
  const valueOf = (latex: string) => Number(latex.replace('{,}', '.'));

  it('finissent exactement sur le score du moteur', () => {
    expect(steps.at(-1)!.row.value).toBe(number(scoreOf(id, pair)));
  });

  it('n’éclairent que des morceaux qui existent dans la formule', () => {
    for (const { terms } of steps) {
      expect(terms.length).toBeGreaterThan(0);
      for (const term of terms) expect(formulas[id].latex).toContain(`term-${term}}`);
    }
  });

  it('n’allument que de vraies arêtes', () => {
    for (const { focus } of steps) for (const [a, b] of focus.edges) expect(toyGraph.hasEdge(a, b)).toBe(true);
  });

  it('s’écrivent en LaTeX sans erreur', () => {
    const options = { trust: true, strict: false, throwOnError: true } as const;
    for (const { row } of steps) {
      expect(() => katex.renderToString(row.label, options)).not.toThrow();
      expect(() => katex.renderToString(row.value, options)).not.toThrow();
    }
    expect(() => katex.renderToString(formulas[id].latex, options)).not.toThrow();
    // Les symboles des phrases sont entre dollars, toujours par deux.
    for (const text of [...steps.map(({ sentence }) => sentence), ...formulas[id].explanation]) {
      const parts = text.split('$');
      expect(parts.length % 2).toBe(1);
      parts.forEach((part, i) => i % 2 === 1 && expect(() => katex.renderToString(part, options)).not.toThrow());
      expect(parts.filter((_, i) => i % 2 === 0).join('')).not.toMatch(/[α-ωΑ-Ω]/);
    }
  });

  it.runIf(id === 'katz')('les contributions affichées s’additionnent, à l’arrondi près', () => {
    const parts = steps.slice(1, -1).reduce((sum, { row }) => sum + valueOf(row.value), 0);
    expect(Math.abs(parts - scoreOf(id, pair))).toBeLessThan(0.0002);
  });

  it.runIf(id === 'ppr')('chaque répartition est une probabilité', () => {
    for (const { focus } of steps) {
      if (!focus.gauges) continue;
      expect(Object.values(focus.gauges).reduce((sum, p) => sum + p, 0)).toBeCloseTo(1, 12);
    }
  });
});
