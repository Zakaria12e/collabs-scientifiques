import type { StoredResults } from '../results/files.ts';
import { standing, type MethodResult, type Results } from './evaluate.ts';
import type { Estimate } from './metrics.ts';

const decimals = (digits: number) =>
  new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const number = decimals(3);
/** La précision@10 est petite : avec 3 décimales, sa marge s'afficherait parfois 0. */
const fineNumber = decimals(4);
const integer = new Intl.NumberFormat('fr-FR');
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', minimumFractionDigits: 1 });

const withMargin = ({ value, margin }: Estimate, format = number) =>
  `${format.format(value)} ± ${format.format(margin)}`;
const names = (methods: readonly MethodResult[]) => methods.map(({ name }) => name).join(', ');

/** Les résultats de l'évaluation, sous forme de texte. */
export function formatReport({ epochs, average, durationSeconds }: StoredResults['evaluation']): string {
  const latest = epochs[epochs.length - 1];
  return [
    `T = ${latest.year}`,
    resultsTable(latest),
    ...conclusions(latest),
    '',
    `Moyenne des ${epochs.length} époques`,
    resultsTable(average),
    ...conclusions(average),
    '',
    'Succès@10 par époque',
    table(
      ['Méthode', ...epochs.map(({ year }) => String(year))],
      average.methods.map(({ name }, m) => [
        name,
        ...epochs.map(({ methods }) => withMargin(methods[m].success)),
      ]),
    ),
    ...epochs.map((epoch) => `${epoch.year} : ${conclusions(epoch)[0]}`),
    '',
    'AUC par époque',
    table(
      ['Méthode', ...epochs.map(({ year }) => String(year))],
      average.methods
        .map(({ name }, m) => [name, ...epochs.map(({ methods }) => withMargin(methods[m].auc))])
        .slice(0, -1),
    ),
    '',
    'Époques',
    table(
      ['Année T', 'Auteurs testés', 'Nouvelles paires', 'Avec un voisin commun'],
      epochs.map((epoch) => [
        String(epoch.year),
        `${integer.format(epoch.authorCount)} sur ${integer.format(epoch.eligibleAuthorCount)}`,
        integer.format(epoch.newPairCount),
        percent.format(epoch.newPairsWithCommonNeighbor / epoch.newPairCount),
      ]),
    ),
    '',
    `Durée totale du calcul : ${integer.format(Math.round(durationSeconds))} s`,
  ].join('\n');
}

function resultsTable({ methods }: Results): string {
  return table(
    ['Méthode', 'Succès@10', 'Précision@10', 'AUC'],
    methods.map(({ id, name, success, precision, auc }) => [
      name,
      withMargin(success),
      withMargin(precision, fineNumber),
      // La référence est un tirage de 10 candidats : l'AUC ne la concerne pas.
      id === 'random' ? '' : withMargin(auc),
    ]),
  );
}

function conclusions(results: Results): string[] {
  return (['success', 'auc'] as const).map((measure) => {
    const label = measure === 'success' ? 'Succès@10' : 'AUC';
    const { top, tied, behind } = standing(results, measure);
    const verdict =
      tied.length === 0
        ? `${top.name} devance toutes les autres méthodes.`
        : `on ne peut pas départager ${names([top, ...tied])}.`;
    return `${label} : ${verdict}${tied.length > 0 && behind.length > 0 ? ` Derrière, avec un écart supérieur à la marge : ${names(behind)}.` : ''}`;
  });
}

function table(header: string[], rows: string[][]): string {
  const widths = header.map((title, c) => Math.max(title.length, ...rows.map((row) => row[c].length)));
  const line = (cells: string[]) => cells.map((cell, c) => cell.padEnd(widths[c])).join('  ').trimEnd();
  return [line(header), line(widths.map((width) => '-'.repeat(width))), ...rows.map(line)].join('\n');
}
