import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import type { Task, TaskResult } from './tasks.ts';

/** La moitié des cœurs : l'ordinateur reste utilisable pendant le calcul. */
export const WORKER_COUNT = Math.max(1, Math.floor(availableParallelism() / 2));

/**
 * Répartit les tâches entre plusieurs cœurs. Chacun prend la suivante dès qu'il
 * a fini. Les résultats sont rendus dans l'ordre des tâches, donc ils ne
 * dépendent pas du nombre de cœurs.
 */
export function runTasks(
  tasks: readonly Task[],
  onProgress: (done: number) => void = () => {},
  workerCount: number = WORKER_COUNT,
): Promise<TaskResult[]> {
  return new Promise((resolve, reject) => {
    if (tasks.length === 0) return resolve([]);
    const results = new Array<TaskResult>(tasks.length);
    const workers = Array.from(
      { length: Math.min(workerCount, tasks.length) },
      () => new Worker(new URL('./worker.ts', import.meta.url)),
    );
    const stop = () => Promise.all(workers.map((worker) => worker.terminate()));
    let next = 0;
    let done = 0;

    for (const worker of workers) {
      let current = next++;
      worker.on('message', (result: TaskResult) => {
        results[current] = result;
        onProgress(++done);
        if (done === tasks.length) {
          void stop().then(() => resolve(results));
        } else if (next < tasks.length) {
          current = next++;
          worker.postMessage(tasks[current]);
        }
      });
      worker.on('error', (error) => void stop().then(() => reject(error)));
      worker.postMessage(tasks[current]);
    }
  });
}
