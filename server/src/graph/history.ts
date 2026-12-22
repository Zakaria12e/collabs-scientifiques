import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { Graph } from './graph.ts';

const DATA_FILE = fileURLToPath(new URL('../../data/collaborations.csv.gz', import.meta.url));
const HEADER = 'auteur1,auteur2,annee,articles';

/** Les lignes du fichier, une colonne par tableau, dans l'ordre des années. */
export interface CollaborationColumns {
  firstAuthors: Int32Array;
  secondAuthors: Int32Array;
  years: Int32Array;
  /** Nombre d'articles cosignés par la paire cette année-là. */
  articles: Int32Array;
}

/**
 * Toutes les collaborations, passées et futures.
 *
 * Les méthodes de prédiction ne reçoivent jamais cet objet, seulement le
 * graphe rendu par `graphAtYear`, qui ne contient rien d'après T.
 */
export class CollaborationHistory {
  readonly authorCount: number;
  readonly columns: CollaborationColumns;
  private readonly graphs = new Map<number, Graph>();

  constructor(authorCount: number, columns: CollaborationColumns) {
    const { years } = columns;
    for (let i = 1; i < years.length; i++) {
      if (years[i] < years[i - 1]) throw new Error('Les collaborations doivent être triées par année.');
    }
    this.authorCount = authorCount;
    this.columns = columns;
  }

  /**
   * Le graphe tel qu'on le connaissait à la fin de l'année T : une arête relie
   * deux auteurs qui ont publié ensemble au moins une fois jusqu'à T inclus.
   */
  graphAtYear(year: number): Graph {
    let graph = this.graphs.get(year);
    if (!graph) {
      // Les lignes sont triées : le passé est le début du fichier, et lui seul est lu.
      const end = this.rowCountUntil(year);
      graph = Graph.fromPairs(
        this.authorCount,
        this.columns.firstAuthors.subarray(0, end),
        this.columns.secondAuthors.subarray(0, end),
      );
      this.graphs.set(year, graph);
    }
    return graph;
  }

  /** Nombre de lignes d'année inférieure ou égale à `year`. */
  rowCountUntil(year: number): number {
    const { years } = this.columns;
    let low = 0;
    let high = years.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (years[middle] <= year) low = middle + 1;
      else high = middle;
    }
    return low;
  }
}

/** Lit le contenu du fichier CSV. */
export function parseCollaborations(text: string): CollaborationHistory {
  const lines = text.split('\n');
  if (lines[0].trim() !== HEADER) {
    throw new Error(`En-tête inattendu : « ${lines[0].trim()} » au lieu de « ${HEADER} ».`);
  }
  if (lines[lines.length - 1].trim() === '') lines.pop();

  const rowCount = lines.length - 1;
  const columns: CollaborationColumns = {
    firstAuthors: new Int32Array(rowCount),
    secondAuthors: new Int32Array(rowCount),
    years: new Int32Array(rowCount),
    articles: new Int32Array(rowCount),
  };
  let lastAuthor = -1;

  for (let row = 0; row < rowCount; row++) {
    const values = lines[row + 1].split(',').map(Number);
    if (values.length !== 4 || !values.every((value) => Number.isInteger(value) && value >= 0)) {
      throw new Error(`Ligne ${row + 2} illisible : « ${lines[row + 1].trim()} ».`);
    }
    const [a, b, year, articles] = values;
    columns.firstAuthors[row] = a;
    columns.secondAuthors[row] = b;
    columns.years[row] = year;
    columns.articles[row] = articles;
    lastAuthor = Math.max(lastAuthor, a, b);
  }
  return new CollaborationHistory(lastAuthor + 1, columns);
}

export function loadHistory(file: string = DATA_FILE): CollaborationHistory {
  return parseCollaborations(gunzipSync(readFileSync(file)).toString('utf8'));
}
