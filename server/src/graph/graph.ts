/** Une paire d'auteurs. */
export type Pair = readonly [number, number];

/**
 * Graphe simple non orienté, en format CSR (« compressed sparse row »).
 *
 * Les voisins de tous les sommets sont rangés bout à bout dans `targets`. Ceux
 * de u occupent les cases offsets[u] à offsets[u + 1] - 1, par numéro croissant.
 *
 * Un sommet est un auteur, désigné par son numéro. Un auteur qui n'a encore
 * rien publié a un degré nul : il est absent du graphe.
 */
export class Graph {
  readonly offsets: Int32Array;
  readonly targets: Int32Array;

  /** Reprend des tableaux CSR déjà construits. Sinon, utiliser `fromPairs`. */
  constructor(offsets: Int32Array, targets: Int32Array) {
    this.offsets = offsets;
    this.targets = targets;
  }

  /**
   * Construit le graphe à partir des paires (sources[i], destinations[i]).
   *
   * Une paire citée plusieurs fois, dans un sens ou dans l'autre, ne donne
   * qu'une arête. Les boucles sont ignorées.
   */
  static fromPairs(
    vertexCount: number,
    sources: ArrayLike<number>,
    destinations: ArrayLike<number>,
  ): Graph {
    // 1. Compter les voisins de chaque sommet, répétitions comprises.
    const starts = new Int32Array(vertexCount + 1);
    for (let i = 0; i < sources.length; i++) {
      if (sources[i] === destinations[i]) continue;
      starts[sources[i] + 1]++;
      starts[destinations[i] + 1]++;
    }
    for (let u = 0; u < vertexCount; u++) starts[u + 1] += starts[u];

    // 2. Ranger chaque voisin dans la zone de son sommet.
    const entries = new Int32Array(starts[vertexCount]);
    const next = starts.slice();
    for (let i = 0; i < sources.length; i++) {
      const a = sources[i];
      const b = destinations[i];
      if (a === b) continue;
      entries[next[a]++] = b;
      entries[next[b]++] = a;
    }

    // 3. Trier chaque zone : les répétitions se suivent, on n'en garde qu'une.
    const offsets = new Int32Array(vertexCount + 1);
    let length = 0;
    for (let u = 0; u < vertexCount; u++) {
      const zone = entries.subarray(starts[u], starts[u + 1]).sort();
      for (let i = 0; i < zone.length; i++) {
        // On écrit toujours avant la zone en cours de lecture, ou sur place.
        if (i === 0 || zone[i] !== entries[length - 1]) entries[length++] = zone[i];
      }
      offsets[u + 1] = length;
    }
    return new Graph(offsets, entries.slice(0, length));
  }

  /** Nombre de numéros d'auteurs, y compris ceux qui sont encore absents. */
  get vertexCount(): number {
    return this.offsets.length - 1;
  }

  get edgeCount(): number {
    return this.targets.length / 2;
  }

  /** k(u), le nombre de voisins de u. */
  degree(u: number): number {
    return this.offsets[u + 1] - this.offsets[u];
  }

  /** Vrai si l'auteur a déjà publié avec quelqu'un. */
  isPresent(u: number): boolean {
    return this.degree(u) > 0;
  }

  /** Γ(u), par numéro croissant. C'est une vue : ne pas la modifier. */
  neighborsOf(u: number): Int32Array {
    return this.targets.subarray(this.offsets[u], this.offsets[u + 1]);
  }

  /** Recherche dichotomique de v parmi les voisins de u. */
  hasEdge(u: number, v: number): boolean {
    let low = this.offsets[u];
    let high = this.offsets[u + 1] - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (this.targets[middle] === v) return true;
      if (this.targets[middle] < v) low = middle + 1;
      else high = middle - 1;
    }
    return false;
  }

  /** Γ(u) ∩ Γ(v), obtenu en fusionnant les deux listes triées. */
  commonNeighbors(u: number, v: number): number[] {
    const a = this.neighborsOf(u);
    const b = this.neighborsOf(v);
    const common: number[] = [];
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        common.push(a[i]);
        i++;
        j++;
      } else if (a[i] < b[j]) i++;
      else j++;
    }
    return common;
  }
}
