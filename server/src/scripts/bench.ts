import type { AddressInfo } from 'node:net';
import { createApp } from '../app.ts';
import { loadEnvironment } from '../environment.ts';
import { createRandom, sample } from '../evaluation/random.ts';
import { loadHistory } from '../graph/history.ts';
import { predictors } from '../predictors/index.ts';
import { openStorage } from '../storage/index.ts';
import { LAST_YEAR } from '../timeline.ts';
import { warmUp } from '../warmUp.ts';

/**
 * Mesure les temps de réponse de l'API par de vraies requêtes HTTP, en année
 * 2017 : c'est le plus grand graphe, donc le cas le plus lent.
 */

const AUTHOR_COUNT = 30;
const PICK_COUNT = 10;

loadEnvironment();
const storage = await openStorage();
const history = loadHistory();
await warmUp(history, storage);
const graph = history.graphAtYear(LAST_YEAR);

const authors = [...Array(graph.vertexCount).keys()];
const ordinary = authors.filter((u) => graph.degree(u) >= 8 && graph.degree(u) <= 30);
const tested = [
  // Les deux extrêmes : le chercheur le plus connecté, et un qui n'a qu'un collaborateur.
  authors.reduce((best, u) => (graph.degree(u) > graph.degree(best) ? u : best)),
  authors.find((u) => graph.degree(u) === 1)!,
  ...sample(ordinary, AUTHOR_COUNT - 2, createRandom(3)),
];

const server = createApp(history, storage).listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const { port } = server.address() as AddressInfo;

async function measure(paths: readonly string[]): Promise<string> {
  const times: number[] = [];
  let failures = 0;
  for (const path of paths) {
    const start = performance.now();
    const response = await fetch(`http://localhost:${port}/api/researchers/${path}`);
    await response.arrayBuffer();
    times.push(performance.now() - start);
    if (!response.ok) failures++;
  }
  times.sort((a, b) => a - b);
  const median = times[times.length >> 1];
  const result = `${median.toFixed(0)} / ${times[times.length - 1].toFixed(0)}`;
  return failures > 0 ? `${result} (${failures} sans résultat)` : result;
}

const rows = [['Méthode', 'Chercheur', 'Révélation', 'Un cas réussi']];
for (const { id, name } of predictors) {
  const query = `year=${LAST_YEAR}&method=${id}`;
  rows.push([
    name,
    await measure(tested.map((u) => `${u}?${query}`)),
    await measure(tested.map((u) => `${u}/reveal?${query}`)),
    await measure(Array.from({ length: PICK_COUNT }, () => `pick?mode=success&${query}`)),
  ]);
}
server.close();
await storage.close();

console.log(`Temps de réponse en ms, médiane / maximum (T = ${LAST_YEAR}, ${tested.length} chercheurs)`);
const widths = rows[0].map((_, c) => Math.max(...rows.map((row) => row[c].length)));
for (const row of rows) console.log(row.map((cell, c) => cell.padEnd(widths[c])).join('  ').trimEnd());
