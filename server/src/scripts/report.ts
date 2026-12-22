import { formatReport } from '../evaluation/report.ts';
import { readResult } from '../results/files.ts';

/** Réaffiche les derniers résultats enregistrés par `npm run precompute`. */
console.log(formatReport(readResult('evaluation')));
