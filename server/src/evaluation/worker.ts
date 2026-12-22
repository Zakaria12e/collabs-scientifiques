import { parentPort } from 'node:worker_threads';
import { runTask, type Task } from './tasks.ts';

/** Exécute les tâches reçues, une par une. */
parentPort?.on('message', (task: Task) => parentPort?.postMessage(runTask(task)));
