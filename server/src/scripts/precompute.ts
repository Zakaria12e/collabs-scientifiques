import { averageEpochs, judgeEpoch, pairsToScore, splitPairScores } from '../evaluation/evaluate.ts';
import { evaluatedMethods } from '../evaluation/methods.ts';
import { runTasks, WORKER_COUNT } from '../evaluation/pool.ts';
import { EPOCHS, prepareEpoch } from '../evaluation/protocol.ts';
import { formatReport } from '../evaluation/report.ts';
import { findContenders, keepSuccesses } from '../evaluation/successCases.ts';
import { shareGraph, type SharedGraph, type Task, type TaskResult } from '../evaluation/tasks.ts';
import { loadEnvironment } from '../environment.ts';
import { loadHistory } from '../graph/history.ts';
import { JsonStorage } from '../storage/jsonStorage.ts';
import { openStorage, RESULTS_FOLDER, type ResultName, type StoredResults } from '../storage/index.ts';
import { TIMELINE } from '../timeline.ts';

/**
 * Calcule et enregistre, pour chaque année de la frise, λ₁ et la liste des cas
 * réussis, puis l'évaluation des méthodes.
 */

const AUTHORS_PER_TASK = 20;
const PAIRS_PER_TASK = 40;
const CONTENDERS_PER_TASK = 200;

const start = performance.now();
const elapsed = () => (performance.now() - start) / 1000;
const log = (message: string) => console.log(`${elapsed().toFixed(0).padStart(4)} s  ${message}`);

loadEnvironment();
const storage = await openStorage();
/** Les fichiers JSON sont toujours écrits : ils servent de secours si MongoDB ne répond plus. */
const backup = new JsonStorage(RESULTS_FOLDER);
async function save<K extends ResultName>(name: K, value: StoredResults[K]): Promise<void> {
  await backup.writeResult(name, value);
  if (storage.kind === 'mongodb') await storage.writeResult(name, value);
}

log('Lecture des collaborations');
const history = loadHistory();
const graphs = new Map<number, SharedGraph>(
  TIMELINE.map((year) => [year, shareGraph(history.graphAtYear(year))]),
);

log(`λ₁ pour les ${TIMELINE.length} années, sur ${WORKER_COUNT} cœurs`);
const eigenvalueResults = await runTasks(
  TIMELINE.map((year): Task => ({ kind: 'eigenvalue', graph: graphs.get(year)! })),
);
const eigenvalues = Object.fromEntries(
  TIMELINE.map((year, i) => [year, eigenvalueResults[i][0][0][0]]),
);
await save('eigenvalues', eigenvalues);

log(`Cas réussis avec Adamic-Adar pour les ${TIMELINE.length} années`);
const contendersByYear = TIMELINE.map((year) => findContenders(history, year));
const successTasks = TIMELINE.map((year, y) =>
  chunks(contendersByYear[y], CONTENDERS_PER_TASK).map(
    (contenders): Task => ({
      kind: 'predictions',
      graph: graphs.get(year)!,
      eigenvalue: eigenvalues[year],
      authors: contenders.map(({ author }) => author),
      methodIds: ['aa'],
    }),
  ),
);
const successResults = await runTasks(successTasks.flat());
let successPosition = 0;
const successCases = Object.fromEntries(
  TIMELINE.map((year, y) => {
    const parts = successResults.slice(successPosition, (successPosition += successTasks[y].length));
    return [year, keepSuccesses(contendersByYear[y], parts.flatMap(([byAuthor]) => byAuthor))];
  }),
);
await save('successCases', successCases);

log(`Évaluation : T = ${EPOCHS.join(', ')}`);
const epochs = EPOCHS.map((year) => prepareEpoch(history, year));
const tasksByEpoch = epochs.map((epoch) => {
  const shared = { graph: graphs.get(epoch.year)!, eigenvalue: eigenvalues[epoch.year] };
  return {
    predictions: chunks(epoch.authors, AUTHORS_PER_TASK).map(
      (authors): Task => ({ kind: 'predictions', ...shared, authors }),
    ),
    pairScores: chunks(pairsToScore(epoch), PAIRS_PER_TASK).map(
      (pairs): Task => ({ kind: 'pairScores', ...shared, pairs }),
    ),
  };
});
const tasks = tasksByEpoch.flatMap(({ predictions, pairScores }) => [...predictions, ...pairScores]);

let nextLog = 0.1;
const taskResults = await runTasks(tasks, (done) => {
  if (done / tasks.length < nextLog) return;
  log(`  ${Math.round((100 * done) / tasks.length)} %`);
  nextLog += 0.1;
});

let position = 0;
const take = (count: number) => mergeByMethod(taskResults.slice(position, (position += count)));
const results = epochs.map((epoch, e) => {
  const predictions = take(tasksByEpoch[e].predictions.length);
  const scores = take(tasksByEpoch[e].pairScores.length).map((byPair) => byPair.flat());
  return judgeEpoch(epoch, { predictions, ...splitPairScores(epoch, scores) });
});

const evaluation = { epochs: results, average: averageEpochs(results), durationSeconds: elapsed() };
await save('evaluation', evaluation);
await storage.close();
log(`Résultats enregistrés dans server/results${storage.kind === 'mongodb' ? ' et dans MongoDB' : ''}`);
console.log(`\n${formatReport(evaluation)}`);

function chunks<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );
}

/** Remet bout à bout les réponses de plusieurs tâches, méthode par méthode. */
function mergeByMethod(parts: readonly TaskResult[]): TaskResult {
  return evaluatedMethods.map((_, m) => parts.flatMap((part) => part[m]));
}
