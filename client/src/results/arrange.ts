import type { EvaluatedId, EvaluationResponse, Results } from '@/api/types';

export type Measure = 'success' | 'auc';

/** Les méthodes seules : la référence au hasard est un repère, pas une concurrente. */
const contenders = (results: Results, measure: Measure) =>
  results.methods.filter(({ id }) => id !== 'random').sort((a, b) => b[measure].value - a[measure].value);

export function areSeparable(results: Results, measure: Measure, a: EvaluatedId, b: EvaluatedId): boolean {
  return results.comparisons[measure].some(
    ({ first, second, separable }) =>
      separable && ((first === a && second === b) || (first === b && second === a)),
  );
}

/**
 * Range les méthodes par valeur, puis réunit celles qu'on ne peut pas
 * départager. Dans un groupe, aucun écart ne dépasse la marge d'erreur.
 */
export function tieGroups(results: Results, measure: Measure): EvaluatedId[][] {
  const groups: EvaluatedId[][] = [];
  for (const { id } of contenders(results, measure)) {
    const current = groups.at(-1);
    if (current?.every((member) => !areSeparable(results, measure, member, id))) current.push(id);
    else groups.push([id]);
  }
  return groups;
}

/**
 * Les égalités que les groupes ne montrent pas. « À égalité » n'est pas une
 * relation transitive : A et C peuvent être départagées sans que B le soit
 * d'aucune des deux. Il faut alors le dire.
 */
export function hiddenTies(results: Results, measure: Measure): [EvaluatedId, EvaluatedId][] {
  const groups = tieGroups(results, measure);
  return groups.flatMap((group, i) =>
    group.flatMap((a) =>
      groups
        .slice(i + 1)
        .flat()
        .filter((b) => !areSeparable(results, measure, a, b))
        .map((b): [EvaluatedId, EvaluatedId] => [a, b]),
    ),
  );
}

export interface Domain {
  min: number;
  max: number;
  ticks: number[];
}

/** L'axe horizontal, assez long pour tous les points et toutes les marges. */
export function domainOf({ epochs, average }: EvaluationResponse, measure: Measure): Domain {
  const highest = Math.max(
    ...epochs.flatMap(({ methods }) => methods.map((method) => method[measure].value)),
    ...average.methods.map((method) => method[measure].value + method[measure].margin),
  );
  // Une AUC se lit à partir de 0,5 : en dessous, le classement serait à l'envers.
  if (measure === 'auc') {
    const max = Math.min(1, Math.ceil((highest + 0.01) / 0.05) * 0.05);
    return { min: 0.48, max, ticks: [0.5, 0.6, 0.7, 0.8, 0.9, 1].filter((tick) => tick <= max + 1e-9) };
  }
  const steps = Math.ceil(highest / 0.05);
  return { min: 0, max: steps * 0.05, ticks: Array.from({ length: steps + 1 }, (_, i) => i * 0.05) };
}

export interface Row {
  id: EvaluatedId;
  /** Milieu de la ligne. */
  y: number;
}

export interface Bracket {
  ids: EvaluatedId[];
  top: number;
  bottom: number;
}

/** Place les lignes dans la hauteur disponible, avec un espace entre les groupes. */
export function placeRows(groups: readonly EvaluatedId[][], height: number): { rows: Row[]; brackets: Bracket[]; rowHeight: number } {
  const count = groups.flat().length;
  /** Part d'une ligne laissée vide entre deux groupes. */
  const separation = 0.55;
  const rowHeight = height / (count + separation * (groups.length - 1));
  const rows: Row[] = [];
  const brackets: Bracket[] = [];
  let top = 0;
  for (const ids of groups) {
    ids.forEach((id, i) => rows.push({ id, y: top + (i + 0.5) * rowHeight }));
    const bottom = top + ids.length * rowHeight;
    if (ids.length > 1) brackets.push({ ids, top, bottom });
    top = bottom + separation * rowHeight;
  }
  return { rows, brackets, rowHeight };
}
