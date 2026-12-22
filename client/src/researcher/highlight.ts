import type { Profile } from '@/api/types';
import { labelAt, labelBox, overlaps, pointAt, type Label, type Point, type Shape } from './circle';
import { citedNeighbor } from './explain';
import { CENTER_RADIUS, type Layout } from './layout';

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
  /** Les numéros à ajouter : le sommet survolé et ses intermédiaires. */
  labels: Label[];
}

const RELAY_RADIUS = 4;

export function centerLabel(center: Point, id: number): Label {
  const text = String(id);
  return { text, x: center.x, y: center.y + CENTER_RADIUS + 16, width: text.length * 9 };
}

export function computeHighlight(profile: Profile, layout: Layout, target: Target): Highlight | null {
  const collaborators = new Map(layout.collaborators.map((node) => [node.id, node]));
  const { center, rings } = layout;
  const placed: Shape[] = [
    { ...center, radius: CENTER_RADIUS },
    labelBox(centerLabel(center, profile.id)),
    // Les prédictions confirmées gardent leur numéro, même éteintes.
    ...layout.arrivals.flatMap(({ id, label, collaboration }) =>
      label && collaboration.status === 'predicted' && id !== target.id ? [labelBox(label)] : [],
    ),
  ];
  const labels: Label[] = [];
  /** Écrit un numéro à la première place libre. Sans place, on ne garde que ceux que cite la phrase. */
  const write = (candidates: Label[], isCited = false) => {
    const free =
      candidates.find((label) => !placed.some((box) => overlaps(box, labelBox(label)))) ??
      (isCited ? candidates[0] : undefined);
    if (!free) return;
    placed.push(labelBox(free));
    labels.push(free);
  };
  /** En face d'un sommet du premier cercle, ou à peine décalé. */
  const beside = (id: number, angle: number, radius: number) =>
    [0, -7, 7, -13, 13].map((shift) => labelAt(center, rings.first, angle + shift / rings.first, radius, String(id)));

  if (target.kind === 'collaborator') {
    const node = collaborators.get(target.id);
    if (!node) return null;
    const linked = profile.edges.flatMap(({ source, target: other }) =>
      source === node.id ? [other] : other === node.id ? [source] : [],
    );
    write(beside(node.id, node.angle, node.radius));
    return {
      target,
      lit: new Set([node.id, ...linked]),
      edges: [[center, node], ...linked.map((id): [Point, Point] => [node, collaborators.get(id)!])],
      relays: [],
      labels,
    };
  }

  const arrival = layout.arrivals.find(({ id }) => id === target.id);
  const prediction = profile.predictions.find(({ id }) => id === target.id);
  const end = arrival ?? layout.predictions.find(({ id }) => id === target.id);
  if (!end) return null;
  if (arrival && arrival.collaboration.status !== 'predicted') write(beside(arrival.id, arrival.angle, arrival.radius));
  else if (end.label) placed.push(labelBox(end.label));

  const common = arrival?.collaboration.commonNeighbors ?? prediction?.commonNeighbors ?? [];
  const visible = common.flatMap(({ id }) => collaborators.get(id) ?? []);
  if (visible.length > 0) {
    // Celui que cite la phrase passe avant les autres.
    const cited = prediction && citedNeighbor(profile, prediction)?.id;
    const ordered = [...visible].sort((a, b) => Number(b.id === cited) - Number(a.id === cited));
    for (const { id, angle, radius } of ordered) write(beside(id, angle, radius), id === cited);
    return {
      target,
      lit: new Set([end.id, ...visible.map(({ id }) => id)]),
      edges: visible.flatMap((node): [Point, Point][] => [[center, node], [node, end]]),
      relays: [],
      labels,
    };
  }

  // Aucun intermédiaire à l'écran : on dessine le chemin exprès. Une collaboration
  // révélée est déjà sur le premier cercle, son trait vers le centre suffit.
  const path = arrival ? null : (prediction?.path ?? (common[0] && [profile.id, common[0].id, end.id]));
  if (!path) return { target, lit: new Set([end.id]), edges: [], relays: [], labels };
  const relays: Relay[] = [];
  const points = path.map((id, step): Point => {
    if (step === 0) return center;
    if (step === path.length - 1) return end;
    const known = step === 1 ? collaborators.get(id) : undefined;
    if (known) {
      write(beside(id, known.angle, known.radius));
      return known;
    }
    const relay = { id, ...pointAt(center, relayRadius(layout, step, path.length - 1), end.angle) };
    relays.push(relay);
    return relay;
  });
  placed.push(...relays.map(({ x, y }) => ({ x, y, radius: RELAY_RADIUS })), { x: end.x, y: end.y, radius: end.radius });
  for (const relay of relays) write(around(relay));
  return {
    target,
    lit: new Set([end.id, ...path.filter((id) => collaborators.has(id))]),
    edges: points.slice(1).map((point, i): [Point, Point] => [points[i], point]),
    relays,
    labels,
  };
}

/** Les places possibles autour d'un intermédiaire : à droite, à gauche, au-dessus, au-dessous. */
function around({ id, x, y }: Relay): Label[] {
  const text = String(id);
  const width = text.length * 8.4;
  const side = width / 2 + 11;
  return [[side, 0], [-side, 0], [0, -17], [0, 17], [side, 14], [-side, 14], [side, -14], [-side, -14]].map(
    ([dx, dy]) => ({ text, width, x: x + dx, y: y + dy }),
  );
}

/** Un auteur à 1 pas est sur le premier cercle, à 2 pas sur le deuxième, puis entre les deux derniers. */
function relayRadius({ rings }: Layout, step: number, length: number): number {
  if (step === 1) return rings.first;
  if (step === 2 || rings.third === null) return rings.second;
  return rings.second + ((rings.third - rings.second) * (step - 2)) / (length - 2);
}
