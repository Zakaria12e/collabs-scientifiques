import { loadEnvironment } from '../environment.ts';
import { formatReport } from '../evaluation/report.ts';
import { openStorage } from '../storage/index.ts';

/** Réaffiche les derniers résultats enregistrés par `npm run precompute`. */
loadEnvironment();
const storage = await openStorage();
const evaluation = await storage.readResult('evaluation');
await storage.close();
if (evaluation) {
  console.log(formatReport(evaluation));
} else {
  console.error("L'évaluation n'a pas encore été calculée. Lancez : npm run precompute");
  process.exitCode = 1;
}
