export interface Link {
  source: number;
  target: number;
}

/**
 * Range les collaborateurs autour du premier cercle : ceux qui ont publié
 * ensemble se retrouvent côte à côte.
 *
 * Renvoie les groupes sans lien entre eux, du plus grand au plus petit. Dans
 * chaque groupe, l'ordre raccourcit les liens. Il ne dépend que des
 * collaborateurs : changer de méthode ne déplace pas le premier cercle.
 */
export function orderCollaborators(ids: readonly number[], links: readonly Link[]): number[][] {
  const neighbors = new Map<number, number[]>(ids.map((id) => [id, []]));
  for (const { source, target } of links) {
    neighbors.get(source)!.push(target);
    neighbors.get(target)!.push(source);
  }
  return components([...ids].sort((a, b) => a - b), neighbors)
    .sort((a, b) => b.length - a.length || a[0] - b[0])
    .map((component) => shortenLinks(chain(component, neighbors), neighbors));
}

function components(ids: number[], neighbors: Map<number, number[]>): number[][] {
  const seen = new Set<number>();
  const groups: number[][] = [];
  for (const start of ids) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (const id of group) {
      for (const other of neighbors.get(id)!) {
        if (seen.has(other)) continue;
        seen.add(other);
        group.push(other);
      }
    }
    groups.push(group.sort((a, b) => a - b));
  }
  return groups;
}

/** Part d'un sommet peu relié, puis ajoute toujours le plus lié aux derniers placés. */
function chain(group: number[], neighbors: Map<number, number[]>): number[] {
  const degree = (id: number) => neighbors.get(id)!.length;
  const remaining = new Set(group);
  const attraction = new Map<number, number>(group.map((id) => [id, 0]));
  let current = group.reduce((best, id) => (degree(id) < degree(best) ? id : best));
  const order: number[] = [];
  while (remaining.size > 0) {
    order.push(current);
    remaining.delete(current);
    // Un lien avec un sommet placé depuis longtemps attire de moins en moins.
    for (const id of remaining) attraction.set(id, attraction.get(id)! * 0.7);
    for (const id of neighbors.get(current)!) attraction.set(id, attraction.get(id)! + 1);
    let next = -1;
    for (const id of remaining) {
      if (next === -1 || attraction.get(id)! > attraction.get(next)!) next = id;
    }
    current = next;
  }
  return order;
}

/** Échange deux voisins de place tant que cela raccourcit les liens. */
function shortenLinks(order: number[], neighbors: Map<number, number[]>): number[] {
  const position = new Map(order.map((id, i) => [id, i]));
  const length = (id: number, at: number, ignored: number) =>
    neighbors
      .get(id)!
      .reduce((sum, other) => (other === ignored ? sum : sum + Math.abs(at - position.get(other)!)), 0);

  for (let pass = 0; pass < order.length; pass++) {
    let changed = false;
    for (let i = 0; i + 1 < order.length; i++) {
      const [a, b] = [order[i], order[i + 1]];
      const before = length(a, i, b) + length(b, i + 1, a);
      const after = length(a, i + 1, b) + length(b, i, a);
      if (after >= before) continue;
      [order[i], order[i + 1]] = [b, a];
      position.set(a, i + 1).set(b, i);
      changed = true;
    }
    if (!changed) break;
  }
  return order;
}
