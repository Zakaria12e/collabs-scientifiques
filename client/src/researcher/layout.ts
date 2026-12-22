import type { PredictionDetails, Profile, Reveal, RevealedCollaboration } from '@/api/types';
import { formatRank } from '@/lib/format';
import {
  labelAt,
  labelBox,
  meanAngle,
  nodeBox,
  normalize,
  overlaps,
  pointAt,
  spread,
  TURN,
  widestGap,
  type Box,
  type Label,
  type Point,
} from './circle';
import { orderCollaborators } from './order';

/**
 * La disposition de l'écran : des données vers des positions, sans rien dessiner.
 *
 * La distance à l'écran est la distance dans le graphe : 1 pour le premier
 * cercle, 2 pour le deuxième, 3 et plus pour le troisième, qui n'existe que si
 * une méthode propose quelqu'un d'aussi lointain.
 */

export const CENTER_RADIUS = 9;
export const PREDICTION_RADIUS = 6;
/** Une prédiction confirmée porte une coche : il lui faut un disque plus grand. */
export const CONFIRMED_RADIUS = 9;
/** Écart minimal entre deux prédictions voisines, en radians : un éventail lisible de loin. */
const PREDICTION_SPACING = 0.075;
/** Au-delà, les nouvelles collaborations restent dans la liste, pas sur le cercle. */
export const MAX_ARRIVALS = 40;

/** Place réservée aux numéros, à l'extérieur du dernier cercle. */
const LABEL_ROOM = { x: 66, y: 36 };
const MARGIN_RIGHT = 20;
/** Largeur d'un numéro à 6 chiffres, avec la distance qui le sépare du cercle. */
const LABEL_REACH = { x: 76, y: 20 };

export interface Size {
  width: number;
  height: number;
}

export interface PlacedNode extends Point {
  id: number;
  angle: number;
  radius: number;
  label: Label | null;
}

export interface PlacedPrediction extends PlacedNode {
  prediction: PredictionDetails;
  /** Les prédictions de même clé ont les mêmes voisins communs. */
  group: string;
}

export interface PlacedArrival extends PlacedNode {
  collaboration: RevealedCollaboration;
}

export interface Layout {
  center: Point;
  rings: { first: number; second: number; third: number | null };
  collaborators: PlacedNode[];
  /** Les prédictions encore à leur place : toutes avant la révélation, puis les non confirmées. */
  predictions: PlacedPrediction[];
  /** Après la révélation, les nouvelles collaborations, sur le premier cercle. */
  arrivals: PlacedArrival[];
  hiddenArrivals: number;
}

/**
 * @param corner angle en bas à gauche à laisser libre : c'est là que s'affiche
 * le bilan. Il est réservé dès le départ, pour que rien ne bouge à la révélation.
 */
export function computeLayout(
  profile: Profile,
  reveal: Reveal | null,
  size: Size,
  corner: Size | null = null,
): Layout {
  const hasDistant = profile.predictions.some(({ distance }) => distance !== 2);
  let edge = Math.max(60, Math.min(size.height / 2 - LABEL_ROOM.y, size.width / 2 - LABEL_ROOM.x));
  while (corner && edge > 60 && reachesCorner(edge, size, corner)) edge -= 1;
  const rings = {
    first: edge * 0.54,
    second: hasDistant ? edge * 0.86 : edge,
    third: hasDistant ? edge : null,
  };
  const center = centerFor(edge, size);

  const collaborators = placeCollaborators(profile, center, rings.first);
  const angles = new Map(collaborators.map(({ id, angle }) => [id, angle]));
  const predictions = placePredictions(profile.predictions, angles, center, rings);
  if (!reveal) return { center, rings, collaborators, predictions, arrivals: [], hiddenArrivals: 0 };

  const ringAfter = placeArrivals(collaborators, predictions, reveal, angles, center, rings.first);
  const confirmed = new Set(reveal.collaborations.filter((c) => c.status === 'predicted').map(({ id }) => id));
  return {
    center,
    rings,
    ...ringAfter,
    // Une prédiction confirmée a rejoint le premier cercle.
    predictions: predictions.filter(({ id }) => !confirmed.has(id)),
  };
}

/** Le graphe est calé à droite : la place libre à gauche porte les textes. */
function centerFor(edge: number, { width, height }: Size): Point {
  return { x: Math.max(width / 2, width - edge - LABEL_ROOM.x - MARGIN_RIGHT), y: height / 2 };
}

/** Vrai si un numéro du dernier cercle pourrait toucher l'angle réservé. */
function reachesCorner(edge: number, size: Size, corner: Size): boolean {
  const center = centerFor(edge, size);
  const below = Math.max(0, size.height - corner.height - LABEL_REACH.y - center.y);
  if (below >= edge) return false;
  return center.x - Math.sqrt(edge ** 2 - below ** 2) - LABEL_REACH.x < corner.width;
}

function placeCollaborators({ collaborators, edges }: Profile, center: Point, radius: number): PlacedNode[] {
  const ids = collaborators.shown.map(({ id }) => id);
  const groups = orderCollaborators(ids, edges);
  const separation = groups.length > 1 ? 0.8 : 0;
  const step = TURN / Math.max(1, ids.length + separation * groups.length);
  const nodeRadius = collaboratorRadius(step * radius);

  // Le plus grand groupe est centré à droite, là où les numéros se superposent le moins.
  let angle = (-(groups[0].length - 1) / 2) * step;
  return groups.flatMap((group) => {
    const placed = group.map((id, i) =>
      placeNode(id, center, radius, angle + i * step, nodeRadius, null),
    );
    angle += (group.length + separation) * step;
    return placed;
  });
}

/** Des sommets plus petits quand le cercle est plein. `spacing` est la distance entre deux voisins. */
function collaboratorRadius(spacing: number): number {
  return Math.min(5, Math.max(2.5, spacing / 3));
}

function placePredictions(
  predictions: readonly PredictionDetails[],
  collaboratorAngles: ReadonlyMap<number, number>,
  center: Point,
  rings: Layout['rings'],
): PlacedPrediction[] {
  const groups = new Map<string, { members: PredictionDetails[]; target: number | null }>();
  for (const prediction of predictions) {
    const relays = relaysOf(prediction);
    const key = relays.join(' ');
    const group = groups.get(key);
    if (group) {
      group.members.push(prediction);
      continue;
    }
    // Le groupe vise la direction moyenne de ses voisins communs visibles.
    const visible = relays.flatMap((id) => collaboratorAngles.get(id) ?? []);
    const target = visible.length > 0 ? (meanAngle(visible) ?? visible[0]) : null;
    groups.set(key, { members: [prediction], target });
  }

  // Sans voisin commun visible, un groupe prend la plus grande place restante.
  const ordered = [...groups].map(([key, group]) => ({ key, ...group }));
  const taken = ordered.flatMap(({ target }) => target ?? []);
  const placedGroups = ordered.map((group) => {
    if (group.target !== null) return { ...group, target: group.target };
    const target = widestGap(taken);
    taken.push(target);
    return { ...group, target };
  });
  placedGroups.sort((a, b) => a.target - b.target || a.members[0].rank - b.members[0].rank);

  const items = placedGroups.flatMap(({ key, members, target }) =>
    members.map((prediction) => ({
      prediction,
      group: key,
      target,
      ring: prediction.distance === 2 ? rings.second : (rings.third ?? rings.second),
      nodeRadius: PREDICTION_RADIUS,
      text: String(prediction.id),
    })),
  );
  const angles = separate(items, center, PREDICTION_SPACING);
  return items.map(({ prediction, group, ring, text }, i) => ({
    ...placeNode(prediction.id, center, ring, angles[i], PREDICTION_RADIUS, text),
    prediction,
    group,
  }));
}

/** Par qui passe la prédiction : ses voisins communs, ou le premier pas du plus court chemin. */
function relaysOf({ commonNeighbors, path }: PredictionDetails): number[] {
  if (commonNeighbors.length > 0) return commonNeighbors.map(({ id }) => id);
  return path ? [path[1]] : [];
}

function placeArrivals(
  collaborators: readonly PlacedNode[],
  predictions: readonly PlacedPrediction[],
  reveal: Reveal,
  collaboratorAngles: ReadonlyMap<number, number>,
  center: Point,
  radius: number,
): Pick<Layout, 'collaborators' | 'arrivals' | 'hiddenArrivals'> {
  const importance = { predicted: 0, missed: 1, unscored: 2, newcomer: 3 };
  const shown = [...reveal.collaborations]
    .sort((a, b) => importance[a.status] - importance[b.status] || (a.rank ?? 0) - (b.rank ?? 0) || a.id - b.id)
    .slice(0, MAX_ARRIVALS);

  // Chacune arrive du côté de ses voisins communs. Les autres prennent les places libres.
  const taken = collaborators.map(({ angle }) => angle);
  const freeSpots = new Map<string, number>();
  const targetOf = ({ id, status, commonNeighbors }: RevealedCollaboration): number => {
    const prediction = predictions.find((p) => p.id === id);
    if (prediction) return prediction.angle;
    const visible = commonNeighbors.flatMap((w) => collaboratorAngles.get(w.id) ?? []);
    const target = visible.length > 0 ? meanAngle(visible) : null;
    if (target !== null) return target;
    if (!freeSpots.has(status)) {
      freeSpots.set(status, widestGap(taken));
      taken.push(freeSpots.get(status)!);
    }
    return freeSpots.get(status)!;
  };

  const total = collaborators.length + shown.length;
  const nodeRadius = collaboratorRadius((TURN * radius) / total);
  const items = [
    ...collaborators.map(({ id, angle }) => ({ id, target: angle, text: null, collaboration: null })),
    ...shown.map((collaboration) => ({
      id: collaboration.id,
      target: targetOf(collaboration),
      text: arrivalText(collaboration),
      collaboration,
    })),
  ]
    .map((item) => ({
      ...item,
      group: '',
      ring: radius,
      nodeRadius: arrivalRadius(item.collaboration, nodeRadius),
    }))
    .sort((a, b) => normalize(a.target) - normalize(b.target));

  // Sur un cercle plein, les rangs restent dans la liste : seuls les numéros des prédictions tiennent.
  const withoutRanks = items.map((item) =>
    item.collaboration?.status === 'missed' ? { ...item, text: null } : item,
  );
  const [chosen, angles] = [items, withoutRanks]
    .map((candidates) => [candidates, separate(candidates, center)] as const)
    .find(([candidates, found]) => isClear(candidates, center, found)) ?? [
    withoutRanks,
    separate(withoutRanks, center),
  ];
  const placed = chosen.map((item, i) => ({
    ...placeNode(item.id, center, radius, angles[i], item.nodeRadius, item.text),
    collaboration: item.collaboration,
  }));
  return {
    collaborators: placed.filter(({ collaboration }) => collaboration === null),
    arrivals: placed.filter((node): node is PlacedArrival => node.collaboration !== null),
    hiddenArrivals: reveal.collaborations.length - shown.length,
  };
}

function arrivalRadius(collaboration: RevealedCollaboration | null, collaboratorRadius: number): number {
  if (!collaboration) return collaboratorRadius;
  return collaboration.status === 'predicted' ? CONFIRMED_RADIUS : Math.min(PREDICTION_RADIUS, collaboratorRadius + 1);
}

/** Une prédiction garde son numéro ; une collaboration manquée montre son rang. */
function arrivalText({ id, status, rank }: RevealedCollaboration): string | null {
  if (status === 'predicted') return String(id);
  return status === 'missed' && rank !== null ? formatRank(rank) : null;
}

interface Item {
  target: number;
  ring: number;
  nodeRadius: number;
  text: string | null;
  group: string;
}

/**
 * Écarte les éléments jusqu'à ce qu'aucun sommet ni numéro n'en recouvre un
 * autre. L'ordre est conservé, donc un groupe reste d'un seul tenant.
 */
function separate(items: readonly Item[], center: Point, spacing = 0): number[] {
  const n = items.length;
  const next = (i: number) => (i + 1) % n;
  const gaps = items.map((item, i) => {
    const other = items[next(i)];
    const pixels = item.nodeRadius + other.nodeRadius + 3 + (item.group === other.group ? 0 : 14);
    return Math.max(spacing, pixels / Math.min(item.ring, other.ring));
  });

  let angles = spread(items.map(({ target }) => target), gaps);
  for (let round = 0; round < 80; round++) {
    const boxes = items.map((item, i) => boxesOf(item, center, angles[i]));
    let clear = true;
    for (let i = 0; i < n; i++) {
      // Un numéro large peut atteindre les éléments suivants, pas seulement le premier.
      for (let ahead = 1; ahead <= Math.min(4, n - 1); ahead++) {
        const j = (i + ahead) % n;
        if (!boxes[i].some((a) => boxes[j].some((b) => overlaps(a, b)))) continue;
        clear = false;
        for (let k = 0; k < ahead; k++) gaps[(i + k) % n] *= 1.08;
      }
    }
    if (clear) break;
    angles = spread(items.map(({ target }) => target), gaps);
  }
  return angles;
}

function isClear(items: readonly Item[], center: Point, angles: readonly number[]): boolean {
  const boxes = items.map((item, i) => boxesOf(item, center, angles[i]));
  return boxes.every((a, i) => boxes.slice(i + 1).every((b) => !a.some((x) => b.some((y) => overlaps(x, y)))));
}

function boxesOf({ ring, nodeRadius, text }: Item, center: Point, angle: number): Box[] {
  const node = nodeBox(pointAt(center, ring, angle), nodeRadius);
  return text === null ? [node] : [node, labelBox(labelAt(center, ring, angle, nodeRadius, text))];
}

function placeNode(
  id: number,
  center: Point,
  ring: number,
  angle: number,
  radius: number,
  text: string | null,
): PlacedNode {
  const label = text === null ? null : labelAt(center, ring, angle, radius, text);
  return { id, angle: normalize(angle), radius, label, ...pointAt(center, ring, angle) };
}
