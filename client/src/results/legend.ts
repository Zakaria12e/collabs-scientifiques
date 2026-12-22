import type { EvaluatedId, EvaluationResponse } from '@/api/types';
import { hiddenTies, type Measure } from './arrange';

/** Comment lire le graphique, avec les égalités que les accolades ne montrent pas. */
export function chartLegend({ epochs, average, methods }: EvaluationResponse, measure: Measure): string {
  const nameOf = (id: EvaluatedId) => methods.find((method) => method.id === id)!.name;
  const ties = hiddenTies(average, measure).map(([a, b]) => `${nameOf(a)} et ${nameOf(b)}`);
  const legend = `Gros point : moyenne des ${epochs.length} époques, avec sa marge d'erreur à 95 %. Petits points : une époque chacun.`;
  return ties.length === 0 ? legend : `${legend} Non départagées non plus : ${ties.join(' ; ')}.`;
}
