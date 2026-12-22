import type { PredictionDetails, Profile, Reveal, RevealedCollaboration } from '@/api/types';
import { formatRank } from '@/lib/format';
import {
  labelAt,
  labelBox,
  meanAngle,
  normalize,
  overlaps,
  pointAt,
  spread,
  TURN,
  widestGap,
  type Disc,
  type Label,
  type Point,
  type Shape,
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
/** Quand le cercle est plein, les anciens collaborateurs bougent 30 fois moins que les nouveaux. */
const KNOWN_WEIGHT = 30;
/** Au-delà, les nouvelles collaborations restent dans la liste, pas sur le cercle. */
export const MAX_ARRIVALS = 40;
/** Au-delà, les rangs des collaborations manquées restent dans la liste : ils couvriraient le vert. */
const MAX_RANKS = 12;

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

  const ringAfter = placeArrivals(collaborators, predictions, reveal, center, rings.first);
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

/**
 * Place les nouvelles collaborations sur le premier cercle.
 *
 * Les anciens collaborateurs ne bougent pas : chaque nouveau venu prend la
 * place libre la plus proche de ses voisins communs. Si tout ne tient pas, on
 * retire d'abord les rangs, puis on réduit les sommets. En dernier recours
 * seulement, les anciens se serrent.
 */
function placeArrivals(
  collaborators: readonly PlacedNode[],
  predictions: readonly PlacedPrediction[],
  reveal: Reveal,
  center: Point,
  radius: number,
): Pick<Layout, 'collaborators' | 'arrivals' | 'hiddenArrivals'> {
  // Les plus importantes choisissent leur place en premier.
  const importance = { predicted: 0, missed: 1, unscored: 2, newcomer: 3 };
  const shown = [...reveal.collaborations]
    .sort((a, b) => importance[a.status] - importance[b.status] || (a.rank ?? 0) - (b.rank ?? 0) || a.id - b.id)
    .slice(0, MAX_ARRIVALS);
  const hiddenArrivals = reveal.collaborations.length - shown.length;

  const targets = targetAngles(shown, collaborators, predictions);
  const itemsFor = (withRanks: boolean, missedRadius: number) =>
    shown.map((collaboration, i): ArrivalItem => {
      const isPredicted = collaboration.status === 'predicted';
      return {
        collaboration,
        target: targets[i],
        ring: radius,
        group: '',
        nodeRadius: isPredicted ? CONFIRMED_RADIUS : missedRadius,
        text: isPredicted || withRanks ? arrivalText(collaboration) : null,
      };
    });
  const finish = (items: readonly ArrivalItem[], angles: readonly number[]): PlacedArrival[] =>
    items.map(({ collaboration, nodeRadius, text }, i) => ({
      ...placeNode(collaboration.id, center, radius, angles[i], nodeRadius, text),
      collaboration,
    }));

  const canShowRanks = shown.filter(({ rank, status }) => status === 'missed' && rank !== null).length <= MAX_RANKS;
  const attempts = [itemsFor(canShowRanks, 6), itemsFor(false, 6), itemsFor(false, 5), itemsFor(false, 4), itemsFor(false, 3)];
  for (const items of attempts) {
    const angles = fitAround(items, collaborators, center);
    if (angles) return { collaborators: [...collaborators], arrivals: finish(items, angles), hiddenArrivals };
  }

  const nodeRadius = collaboratorRadius((TURN * radius) / (collaborators.length + shown.length));
  const everyone = [
    ...collaborators.map(({ id, angle }) => ({
      id,
      collaboration: null,
      target: angle,
      ring: radius,
      group: '',
      nodeRadius,
      text: null,
      weight: KNOWN_WEIGHT,
    })),
    ...itemsFor(false, nodeRadius).map((item, i) => ({
      ...item,
      id: item.collaboration.id,
      nodeRadius: Math.min(item.nodeRadius, nodeRadius + 2),
      // Sans voisin commun, autant se répartir : un groupe entier pousserait trop les anciens.
      target: item.collaboration.commonNeighbors.length > 0 ? item.target : (TURN * (i + 0.5)) / shown.length,
    })),
  ].sort((a, b) => normalize(a.target) - normalize(b.target));
  const angles = separate(everyone, center);
  const placed = everyone.map((item, i) => ({
    ...placeNode(item.id, center, radius, angles[i], item.nodeRadius, item.text),
    collaboration: item.collaboration,
  }));
  return {
    collaborators: placed.filter(({ collaboration }) => collaboration === null),
    arrivals: placed.filter((node): node is PlacedArrival => node.collaboration !== null),
    hiddenArrivals,
  };
}

interface ArrivalItem extends Item {
  collaboration: RevealedCollaboration;
}

/** De quel côté arrive chaque nouvelle collaboration. */
function targetAngles(
  arrivals: readonly RevealedCollaboration[],
  collaborators: readonly PlacedNode[],
  predictions: readonly PlacedPrediction[],
): number[] {
  const known = new Map(collaborators.map(({ id, angle }) => [id, angle]));
  // Sans voisin commun, aucun côté n'est préférable : on remplit le plus grand espace libre.
  const taken = [...known.values()];
  const freeSpots = new Map<string, number>();
  return arrivals.map(({ id, status, commonNeighbors }) => {
    const prediction = predictions.find((p) => p.id === id);
    if (prediction) return prediction.angle;
    const visible = commonNeighbors.flatMap((w) => known.get(w.id) ?? []);
    const target = visible.length > 0 ? meanAngle(visible) : null;
    if (target !== null) return target;
    if (!freeSpots.has(status)) {
      freeSpots.set(status, widestGap(taken));
      taken.push(freeSpots.get(status)!);
    }
    return freeSpots.get(status)!;
  });
}

/**
 * Cherche, pour chaque élément, la place libre la plus proche de sa cible, en
 * s'en éloignant de 1 px à la fois. Renvoie `null` si l'un d'eux n'en a aucune.
 */
function fitAround(items: readonly Item[], obstacles: readonly PlacedNode[], center: Point): number[] | null {
  const taken: Shape[] = obstacles.map(({ x, y, radius }): Disc => ({ x, y, radius: radius + 1.5 }));
  const angles: number[] = [];
  for (const item of items) {
    const step = 1 / item.ring;
    let found: number | null = null;
    for (let i = 0; i * step <= Math.PI && found === null; i++) {
      for (const angle of i === 0 ? [item.target] : [item.target + i * step, item.target - i * step]) {
        const [node, ...labels] = shapesOf(item, center, angle);
        const shapes = [{ ...node, radius: item.nodeRadius + 1 }, ...labels];
        if (shapes.some((shape) => taken.some((other) => overlaps(shape, other)))) continue;
        found = angle;
        taken.push(...shapes);
        break;
      }
    }
    if (found === null) return null;
    angles.push(found);
  }
  return angles;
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
  weight?: number;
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

  const targets = items.map(({ target }) => target);
  const weights = items.map(({ weight }) => weight ?? 1);
  let angles = spread(targets, gaps, weights);
  for (let round = 0; round < 80; round++) {
    const boxes = items.map((item, i) => shapesOf(item, center, angles[i]));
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
    angles = spread(targets, gaps, weights);
  }
  return angles;
}

function shapesOf({ ring, nodeRadius, text }: Item, center: Point, angle: number): [Disc, ...Shape[]] {
  const node = { ...pointAt(center, ring, angle), radius: nodeRadius };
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
