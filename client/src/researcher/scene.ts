import type { Profile, Reveal, RevealedCollaboration } from '@/api/types';
import { normalize, TURN, type Point } from './circle';
import type { Layout, PlacedNode } from './layout';
import { HORIZON } from './timelineScale';

/**
 * Une scène est l'image exacte de l'écran à un instant : où est chaque auteur,
 * de quelle couleur, et où en est la frise. Aucune animation n'est cachée
 * ailleurs : pour avancer, reculer ou s'arrêter, il suffit d'une autre scène.
 */

/** Les aspects que peut prendre un auteur. Pendant une transition, deux se mélangent. */
export type Tone = 'known' | 'predicted' | 'confirmed' | 'missed' | 'newcomer';
export type Tones = Partial<Record<Tone, number>>;

export interface Actor {
  id: number;
  /** Position par rapport au centre : tourner ne fait jamais quitter le cercle. */
  angle: number;
  distance: number;
  size: number;
  /** Présence de chaque aspect, de 0 (invisible) à 1. */
  tones: Tones;
  /** Longueur du trait plein qui part du centre, de 0 à 1. */
  reach: number;
  /** Le texte affiché avec chaque aspect : un numéro, un rang, ou rien. */
  labels: Partial<Record<Tone, string>>;
}

export interface SceneEdge {
  source: number;
  target: number;
  presence: number;
}

/** Nouveaux collaborateurs d'une année. Les nombres grandissent pendant l'animation. */
export interface Bar {
  known: number;
  confirmed: number;
  missed: number;
  newcomer: number;
}

export interface Scene {
  center: Point;
  rings: { first: number; second: number; third: number; thirdPresence: number };
  actors: ReadonlyMap<number, Actor>;
  edges: ReadonlyMap<string, SceneEdge>;
  timeline: {
    /** La limite entre le connu et l'inconnu : 2018 veut dire « fin 2017 ». */
    cursor: number;
    /** Fin de la zone inconnue, deux ans après T. */
    horizon: number;
    bars: ReadonlyMap<number, Bar>;
  };
}

/** Présence d'une prédiction que la suite n'a pas confirmée. */
export const FADED = 0.45;

export const emptyBar: Bar = { known: 0, confirmed: 0, missed: 0, newcomer: 0 };

/** L'écran au repos, avant ou après la révélation. */
export function restScene(profile: Profile, layout: Layout, reveal: Reveal | null): Scene {
  const actors = new Map<number, Actor>();
  const { rings } = layout;
  const add = (node: PlacedNode, distance: number, tone: Tone, presence = 1) =>
    actors.set(node.id, {
      id: node.id,
      angle: node.angle,
      distance,
      size: node.radius,
      tones: { [tone]: presence },
      reach: tone === 'confirmed' ? 1 : 0,
      labels: node.label ? { [tone]: node.label.text } : {},
    });

  for (const node of layout.collaborators) add(node, rings.first, 'known');
  for (const node of layout.predictions) {
    const ring = node.prediction.distance === 2 ? rings.second : (rings.third ?? rings.second);
    add(node, ring, 'predicted', reveal ? FADED : 1);
  }
  for (const node of layout.arrivals) add(node, rings.first, toneOf(node.collaboration));

  const bars = new Map<number, Bar>(
    profile.history.map(({ year, newCollaborators }) => [year, { ...emptyBar, known: newCollaborators }]),
  );
  for (const collaboration of reveal?.collaborations ?? []) {
    const bar = bars.get(collaboration.year) ?? emptyBar;
    const tone = toneOf(collaboration);
    bars.set(collaboration.year, { ...bar, [tone]: bar[tone] + 1 });
  }

  return {
    center: layout.center,
    rings: {
      first: rings.first,
      second: rings.second,
      third: rings.third ?? rings.second,
      thirdPresence: rings.third === null ? 0 : 1,
    },
    actors,
    edges: new Map(
      profile.edges.map(({ source, target }) => [`${source}-${target}`, { source, target, presence: 1 }]),
    ),
    timeline: {
      cursor: (reveal?.revealedYears.at(-1) ?? profile.year) + 1,
      horizon: profile.year + HORIZON + 1,
      bars,
    },
  };
}

function toneOf({ status }: RevealedCollaboration): 'confirmed' | 'missed' | 'newcomer' {
  if (status === 'predicted') return 'confirmed';
  return status === 'newcomer' ? 'newcomer' : 'missed';
}

export const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;

/** Tourne par le plus court des deux côtés. */
export function mixAngle(from: number, to: number, progress: number): number {
  const turn = normalize(to - from);
  return from + (turn > TURN / 2 ? turn - TURN : turn) * progress;
}

/**
 * Passe d'une scène à une autre. Un auteur présent dans les deux glisse vers sa
 * nouvelle place ; les autres apparaissent ou disparaissent sur place.
 */
export function mixScenes(from: Scene, to: Scene, progress: number): Scene {
  const actors = new Map<number, Actor>();
  for (const id of new Set([...from.actors.keys(), ...to.actors.keys()])) {
    actors.set(id, mixActors(from.actors.get(id), to.actors.get(id), progress));
  }
  const edges = new Map<string, SceneEdge>();
  for (const key of new Set([...from.edges.keys(), ...to.edges.keys()])) {
    const [before, after] = [from.edges.get(key), to.edges.get(key)];
    edges.set(key, {
      ...(after ?? before)!,
      presence: mix(before?.presence ?? 0, after?.presence ?? 0, progress),
    });
  }
  const bars = new Map<number, Bar>();
  for (const year of new Set([...from.timeline.bars.keys(), ...to.timeline.bars.keys()])) {
    const [before, after] = [from.timeline.bars.get(year) ?? emptyBar, to.timeline.bars.get(year) ?? emptyBar];
    bars.set(year, {
      known: mix(before.known, after.known, progress),
      confirmed: mix(before.confirmed, after.confirmed, progress),
      missed: mix(before.missed, after.missed, progress),
      newcomer: mix(before.newcomer, after.newcomer, progress),
    });
  }
  return {
    center: { x: mix(from.center.x, to.center.x, progress), y: mix(from.center.y, to.center.y, progress) },
    rings: mixRings(from.rings, to.rings, progress),
    actors,
    edges,
    timeline: {
      cursor: mix(from.timeline.cursor, to.timeline.cursor, progress),
      horizon: mix(from.timeline.horizon, to.timeline.horizon, progress),
      bars,
    },
  };
}

export const mixRings = (from: Scene['rings'], to: Scene['rings'], progress: number): Scene['rings'] => ({
  first: mix(from.first, to.first, progress),
  second: mix(from.second, to.second, progress),
  third: mix(from.third, to.third, progress),
  thirdPresence: mix(from.thirdPresence, to.thirdPresence, progress),
});

function mixActors(from: Actor | undefined, to: Actor | undefined, progress: number): Actor {
  if (!from || !to) {
    const actor = (from ?? to)!;
    return { ...actor, tones: scaleTones(actor.tones, from ? 1 - progress : progress) };
  }
  const tones: Tones = {};
  for (const tone of new Set([...Object.keys(from.tones), ...Object.keys(to.tones)] as Tone[])) {
    tones[tone] = mix(from.tones[tone] ?? 0, to.tones[tone] ?? 0, progress);
  }
  return {
    id: to.id,
    angle: mixAngle(from.angle, to.angle, progress),
    distance: mix(from.distance, to.distance, progress),
    size: mix(from.size, to.size, progress),
    reach: mix(from.reach, to.reach, progress),
    tones,
    labels: { ...from.labels, ...to.labels },
  };
}

export function scaleTones(tones: Tones, factor: number): Tones {
  return Object.fromEntries(Object.entries(tones).map(([tone, value]) => [tone, value * factor]));
}
