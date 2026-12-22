import { connectedComponents } from '../graph/components.ts';
import { loadDataset } from '../graph/load.ts';
import { largestEigenvalue } from '../graph/spectral.ts';
import { degreeStatistics, diameter, triangleStatistics } from '../graph/statistics.ts';

/** Affiche les mesures du réseau, toutes calculées à partir du fichier SNAP. */

const integer = new Intl.NumberFormat('fr-FR');
const decimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 4 });
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', minimumFractionDigits: 1 });

const { raw, fullGraph, graph } = loadDataset();
const degrees = degreeStatistics(graph);
const triangles = triangleStatistics(graph);

const rows: [string, string][] = [
  ['Lignes de données', integer.format(raw.lineCount)],
  ['Boucles', integer.format(raw.loopCount)],
  ['Graphe complet, sommets', integer.format(fullGraph.vertexCount)],
  ['Graphe complet, arêtes', integer.format(fullGraph.edgeCount)],
  ['Graphe complet, composantes', integer.format(connectedComponents(fullGraph).length)],
  ['Plus grande composante, sommets', integer.format(graph.vertexCount)],
  ['Plus grande composante, arêtes', integer.format(graph.edgeCount)],
  ['Degré moyen', decimal.format(degrees.mean)],
  ['Degré médian', integer.format(degrees.median)],
  ['Degré maximum', `${integer.format(degrees.max)} (chercheur ${degrees.maxId})`],
  ['Clustering moyen', decimal.format(triangles.averageClustering)],
  ['Transitivité', decimal.format(triangles.transitivity)],
  ['Triangles', integer.format(triangles.triangleCount)],
  ['Diamètre', integer.format(diameter(graph))],
  ['Plus grande valeur propre λ₁', decimal.format(largestEigenvalue(graph))],
  ['Arêtes avec un voisin commun', percent.format(triangles.edgesWithCommonNeighbor)],
];

const width = Math.max(...rows.map(([label]) => label.length));
for (const [label, value] of rows) console.log(`${label.padEnd(width)}  ${value}`);
