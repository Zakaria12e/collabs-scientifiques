import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { largestComponent } from './components.ts';
import { Graph, type Edge } from './graph.ts';

const DATA_FILE = fileURLToPath(new URL('../../data/ca-GrQc.txt.gz', import.meta.url));

/** Le contenu brut du fichier SNAP, avant tout nettoyage. */
export interface RawEdgeList {
  /** Nombre de lignes de données, commentaires exclus. */
  lineCount: number;
  /** Nombre de lignes qui relient un sommet à lui-même. */
  loopCount: number;
  vertexIds: Set<number>;
  edges: Edge[];
}

/**
 * Lit une liste d'arêtes au format SNAP : une paire d'identifiants par ligne,
 * les lignes qui commencent par `#` étant des commentaires.
 */
export function parseEdgeList(text: string): RawEdgeList {
  const vertexIds = new Set<number>();
  const edges: Edge[] = [];
  let lineCount = 0;
  let loopCount = 0;

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;

    const [a, b] = line.split(/\s+/).map(Number);
    if (!Number.isInteger(a) || !Number.isInteger(b)) {
      throw new Error(`Ligne illisible dans le fichier d'arêtes : « ${line} ».`);
    }

    lineCount++;
    // Le sommet compte même si sa seule ligne est une boucle.
    vertexIds.add(a);
    vertexIds.add(b);
    if (a === b) loopCount++;
    else edges.push([a, b]);
  }

  return { lineCount, loopCount, vertexIds, edges };
}

export interface Dataset {
  raw: RawEdgeList;
  /** Tous les chercheurs du fichier, sans les boucles. */
  fullGraph: Graph;
  /** La plus grande composante connexe, sur laquelle travaille l'application. */
  graph: Graph;
}

export function loadDataset(file: string = DATA_FILE): Dataset {
  const raw = parseEdgeList(gunzipSync(readFileSync(file)).toString('utf8'));
  const fullGraph = Graph.fromEdges(raw.vertexIds, raw.edges);
  return { raw, fullGraph, graph: largestComponent(fullGraph) };
}
