/** Une arête, donnée par les identifiants d'origine de ses deux extrémités. */
export type Edge = readonly [number, number];

/**
 * Graphe simple non orienté, stocké en listes d'adjacence.
 *
 * Les sommets sont numérotés de 0 à n - 1 dans l'ordre croissant de leurs
 * identifiants d'origine. Tous les algorithmes travaillent sur ces indices ;
 * les identifiants ne servent qu'à l'affichage.
 *
 * Un graphe ne change jamais après sa création. Retirer une arête donne un
 * nouveau graphe (voir `withoutEdge`).
 */
export class Graph {
  /** ids[i] est l'identifiant d'origine du sommet i. */
  readonly ids: Int32Array;
  /** neighbors[i] est Γ(i), trié par indice croissant. */
  readonly neighbors: readonly Int32Array[];
  readonly edgeCount: number;
  private readonly indexById: ReadonlyMap<number, number>;

  private constructor(
    ids: Int32Array,
    neighbors: readonly Int32Array[],
    edgeCount: number,
    indexById: ReadonlyMap<number, number>,
  ) {
    this.ids = ids;
    this.neighbors = neighbors;
    this.edgeCount = edgeCount;
    this.indexById = indexById;
  }

  /**
   * Construit le graphe simple associé à une liste d'arêtes : les boucles sont
   * retirées et les deux sens d'une même arête sont fusionnés.
   *
   * @param vertexIds tous les sommets, y compris ceux qui n'ont aucune arête
   */
  static fromEdges(vertexIds: Iterable<number>, edges: Iterable<Edge>): Graph {
    const ids = Int32Array.from(new Set(vertexIds)).sort();
    const indexById = new Map<number, number>();
    ids.forEach((id, index) => indexById.set(id, index));

    const neighborSets = Array.from(ids, () => new Set<number>());
    for (const [idA, idB] of edges) {
      const a = indexById.get(idA);
      const b = indexById.get(idB);
      if (a === undefined || b === undefined) {
        throw new Error(`L'arête ${idA}-${idB} utilise un sommet absent du graphe.`);
      }
      if (a === b) continue;
      neighborSets[a].add(b);
      neighborSets[b].add(a);
    }

    const neighbors = neighborSets.map((set) => Int32Array.from(set).sort());
    const degreeSum = neighbors.reduce((sum, list) => sum + list.length, 0);
    return new Graph(ids, neighbors, degreeSum / 2, indexById);
  }

  get vertexCount(): number {
    return this.ids.length;
  }

  /** k(u), le nombre de voisins de u. */
  degree(u: number): number {
    return this.neighbors[u].length;
  }

  /** Indice du sommet qui porte cet identifiant, ou `undefined` s'il n'existe pas. */
  indexOf(id: number): number | undefined {
    return this.indexById.get(id);
  }

  /** Recherche dichotomique de v dans Γ(u). */
  hasEdge(u: number, v: number): boolean {
    const list = this.neighbors[u];
    let low = 0;
    let high = list.length - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (list[middle] === v) return true;
      if (list[middle] < v) low = middle + 1;
      else high = middle - 1;
    }
    return false;
  }

  /** Chaque arête une seule fois, sous la forme [u, v] avec u < v (indices). */
  *edges(): Generator<[number, number]> {
    for (let u = 0; u < this.vertexCount; u++) {
      for (const v of this.neighbors[u]) {
        if (u < v) yield [u, v];
      }
    }
  }

  /**
   * Le même graphe sans l'arête {a, b} (indices).
   *
   * Seules les listes de a et de b sont recopiées, les autres sont partagées.
   * Le graphe d'origine reste intact : c'est ce qui permet de cacher un lien
   * pour une requête sans gêner les autres.
   */
  withoutEdge(a: number, b: number): Graph {
    if (!this.hasEdge(a, b)) {
      throw new Error(`Les sommets ${this.ids[a]} et ${this.ids[b]} ne sont pas reliés.`);
    }
    const neighbors = this.neighbors.slice();
    neighbors[a] = this.neighbors[a].filter((v) => v !== b);
    neighbors[b] = this.neighbors[b].filter((v) => v !== a);
    return new Graph(this.ids, neighbors, this.edgeCount - 1, this.indexById);
  }
}
