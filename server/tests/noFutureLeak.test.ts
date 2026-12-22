import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createRandom, randomInteger } from '../src/evaluation/random.ts';
import type { Graph } from '../src/graph/graph.ts';
import { CollaborationHistory, loadHistory } from '../src/graph/history.ts';
import { largestEigenvalue } from '../src/graph/spectral.ts';
import { predictors } from '../src/predictors/index.ts';
import { topPredictions } from '../src/predictors/ranking.ts';

/** Règle 3 : une prédiction faite en année T n'utilise que les arêtes d'année ≤ T. */

const history = loadHistory();

/** Compare élément par élément : `toEqual` est trop lent sur des millions de cases. */
function identical(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** L'auteur le plus connecté, un auteur de degré 1 et un auteur de degré 10. */
function testedAuthors(graph: Graph): number[] {
  const authors = [...Array(graph.vertexCount).keys()];
  const hub = authors.reduce((best, u) => (graph.degree(u) > graph.degree(best) ? u : best));
  return [hub, authors.find((u) => graph.degree(u) === 1)!, authors.find((u) => graph.degree(u) === 10)!];
}

/** Recopie l'historique en réécrivant les lignes à partir de `start`. */
function rewriteFrom(start: number, end: number, authors: number[]): CollaborationHistory {
  const firstAuthors = history.columns.firstAuthors.slice();
  const secondAuthors = history.columns.secondAuthors.slice();
  const random = createRandom(start);
  for (let row = start; row < end; row++) {
    firstAuthors[row] = authors[row % authors.length];
    secondAuthors[row] = randomInteger(random, history.authorCount);
  }
  return new CollaborationHistory(history.authorCount, { ...history.columns, firstAuthors, secondAuthors });
}

describe.each([2005, 2011, 2017])('prédictions faites en %i', { timeout: 30_000 }, (year) => {
  const graph = history.graphAtYear(year);
  const authors = testedAuthors(graph);
  const firstFutureRow = history.rowCountUntil(year);

  it("sont identiques au bit près si l'on falsifie tout l'avenir", () => {
    const lastRow = history.columns.years.length;
    expect(lastRow - firstFutureRow).toBeGreaterThan(100_000);
    const falsified = rewriteFrom(firstFutureRow, lastRow, authors).graphAtYear(year);

    expect(identical(falsified.offsets, graph.offsets)).toBe(true);
    expect(identical(falsified.targets, graph.targets)).toBe(true);
    expect(largestEigenvalue(falsified)).toBe(largestEigenvalue(graph));
    for (const predictor of predictors) {
      for (const u of authors) {
        const scores = predictor.scoreFrom(graph, u);
        const falsifiedScores = predictor.scoreFrom(falsified, u);
        expect(identical(falsifiedScores, scores), `${predictor.name}, auteur ${u}`).toBe(true);
        expect(topPredictions(falsifiedScores, u, 10)).toEqual(topPredictions(scores, u, 10));
      }
    }
  });

  it("changent si l'on falsifie l'année T elle-même", () => {
    // Contrôle inverse : sans lui, le test précédent pourrait ne rien détecter.
    const falsified = rewriteFrom(firstFutureRow - 30, firstFutureRow, authors).graphAtYear(year);
    for (const predictor of predictors) {
      for (const u of authors) {
        const same = identical(predictor.scoreFrom(falsified, u), predictor.scoreFrom(graph, u));
        expect(same, `${predictor.name}, auteur ${u}`).toBe(false);
      }
    }
  });
});

describe('code des méthodes', () => {
  it("n'importe ni l'historique complet, ni le module qui lit l'avenir", () => {
    const folder = new URL('../src/predictors/', import.meta.url);
    const files = readdirSync(folder);
    expect(files.length).toBeGreaterThanOrEqual(7);
    for (const file of files) {
      const imports = readFileSync(new URL(file, folder), 'utf8').match(/from '[^']+'/g) ?? [];
      expect(imports.filter((line) => /history|future|evaluation/.test(line)), file).toEqual([]);
    }
  });
});
