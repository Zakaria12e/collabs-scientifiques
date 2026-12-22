import { futureCollaborations, HORIZON } from '../evaluation/future.ts';
import { loadHistory } from '../graph/history.ts';
import { largestEigenvalue } from '../graph/spectral.ts';
import { graphStatistics } from '../graph/statistics.ts';
import { drawPool } from '../researchers/picks.ts';

/**
 * Affiche les mesures du graphe à l'année T, toutes calculées à partir du fichier.
 * Usage : npm run stats, ou npm run stats -- 2009
 */

const year = Number(process.argv[2] ?? 2017);
if (!Number.isInteger(year)) {
  console.error(`« ${process.argv[2]} » n'est pas une année. Essayez : npm run stats -- 2009`);
  process.exit(1);
}

const integer = new Intl.NumberFormat('fr-FR');
const decimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', minimumFractionDigits: 1 });

const history = loadHistory();
const graph = history.graphAtYear(year);
const statistics = graphStatistics(graph);
const { activePairCount, newPairs } = futureCollaborations(history, year);
const withCommonNeighbor = newPairs.filter(([u, v]) => graph.commonNeighbors(u, v).length > 0);

const rows: [string, string][] = [
  ['Sommets', integer.format(statistics.authorCount)],
  ['Arêtes', integer.format(statistics.edgeCount)],
  ['Degré moyen', decimal.format(statistics.meanDegree)],
  ['Degré médian', integer.format(statistics.medianDegree)],
  ['Degré maximum', integer.format(statistics.maxDegree)],
  ['Composantes connexes', integer.format(statistics.componentCount)],
  ['Taille de la plus grande', integer.format(statistics.largestComponent)],
  ['Plus grande valeur propre λ₁', decimal.format(largestEigenvalue(graph))],
];
if (activePairCount > 0) {
  const { readableCount, authors } = drawPool(history, year);
  rows.push(
    [`Paires actives en ${year + 1}-${year + HORIZON}`, integer.format(activePairCount)],
    [
      'Dont vraiment nouvelles',
      `${integer.format(newPairs.length)} (${percent.format(newPairs.length / activePairCount)})`,
    ],
    [
      `Nouvelles avec un voisin commun en ${year}`,
      percent.format(withCommonNeighbor.length / newPairs.length),
    ],
    ['Chercheurs ayant 8 à 30 collaborateurs', integer.format(readableCount)],
    [
      'Écartés du tirage, sans nouvelle collaboration',
      `${integer.format(readableCount - authors.length)} (${percent.format(1 - authors.length / readableCount)})`,
    ],
  );
}

console.log(`Graphe à la fin de ${year}`);
const width = Math.max(...rows.map(([label]) => label.length));
for (const [label, value] of rows) console.log(`${label.padEnd(width)}  ${value}`);
