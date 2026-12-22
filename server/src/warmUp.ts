import type { CollaborationHistory } from './graph/history.ts';
import { rememberEigenvalue } from './graph/spectral.ts';
import type { Storage } from './storage/index.ts';
import { TIMELINE } from './timeline.ts';

/**
 * Prépare le graphe et λ₁ de chaque année avant la première requête, pour que
 * déplacer la frise réponde tout de suite.
 *
 * @returns faux si λ₁ n'a pas été précalculé : il le sera à la demande, plus lentement
 */
export async function warmUp(history: CollaborationHistory, storage: Storage): Promise<boolean> {
  const eigenvalues = await storage.readResult('eigenvalues');
  for (const year of TIMELINE) {
    const graph = history.graphAtYear(year);
    const eigenvalue = eigenvalues?.[year];
    if (eigenvalue !== undefined) rememberEigenvalue(graph, eigenvalue);
  }
  return eigenvalues !== null;
}
