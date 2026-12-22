import type { Profile } from '@/api/types';
import { pointAt, type Point } from './circle';
import type { Layout } from './layout';

/** Le sommet survolé ou qui a le focus, dans le graphe ou dans la liste. */
export type Target = { kind: 'collaborator' | 'prediction' | 'arrival'; id: number };

/** Un auteur absent de l'écran, dessiné seulement pour montrer un chemin. */
export interface Relay extends Point {
  id: number;
}

export interface Highlight {
  target: Target;
  /** Les sommets qui restent allumés. Le centre l'est toujours. */
  lit: ReadonlySet<number>;
  /** Les vraies arêtes à montrer, une par une. */
  edges: [Point, Point][];
  relays: Relay[];
}

export function computeHighlight(profile: Profile, layout: Layout, target: Target): Highlight | null {
  const collaborators = new Map(layout.collaborators.map((node) => [node.id, node]));

  if (target.kind === 'collaborator') {
    const node = collaborators.get(target.id);
    if (!node) return null;
    const linked = profile.edges.flatMap(({ source, target: other }) =>
      source === node.id ? [other] : other === node.id ? [source] : [],
    );
    return {
      target,
      lit: new Set([node.id, ...linked]),
      edges: [[layout.center, node], ...linked.map((id): [Point, Point] => [node, collaborators.get(id)!])],
      relays: [],
    };
  }

  const arrival = layout.arrivals.find(({ id }) => id === target.id);
  const prediction = profile.predictions.find(({ id }) => id === target.id);
  const end = arrival ?? layout.predictions.find(({ id }) => id === target.id);
  if (!end) return null;

  const common = arrival?.collaboration.commonNeighbors ?? prediction?.commonNeighbors ?? [];
  const visible = common.flatMap(({ id }) => collaborators.get(id) ?? []);
  if (visible.length > 0) {
    return {
      target,
      lit: new Set([end.id, ...visible.map(({ id }) => id)]),
      edges: visible.flatMap((node): [Point, Point][] => [[layout.center, node], [node, end]]),
      relays: [],
    };
  }

  // Aucun intermédiaire à l'écran : on dessine le chemin exprès. Une collaboration
  // révélée est déjà sur le premier cercle, son trait vers le centre suffit.
  const path = arrival ? null : (prediction?.path ?? (common[0] && [profile.id, common[0].id, end.id]));
  if (!path) return { target, lit: new Set([end.id]), edges: [], relays: [] };
  const relays: Relay[] = [];
  const points = path.map((id, step): Point => {
    if (step === 0) return layout.center;
    if (step === path.length - 1) return end;
    const known = step === 1 ? collaborators.get(id) : undefined;
    if (known) return known;
    const relay = { id, ...pointAt(layout.center, relayRadius(layout, step, path.length - 1), end.angle) };
    relays.push(relay);
    return relay;
  });
  return {
    target,
    lit: new Set([end.id, ...path.filter((id) => collaborators.has(id))]),
    edges: points.slice(1).map((point, i): [Point, Point] => [points[i], point]),
    relays,
  };
}

/** Un auteur à 1 pas est sur le premier cercle, à 2 pas sur le deuxième, puis entre les deux derniers. */
function relayRadius({ rings }: Layout, step: number, length: number): number {
  if (step === 1) return rings.first;
  if (step === 2 || rings.third === null) return rings.second;
  return rings.second + ((rings.third - rings.second) * (step - 2)) / (length - 2);
}
