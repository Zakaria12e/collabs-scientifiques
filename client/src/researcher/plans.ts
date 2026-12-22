import type { Profile, Reveal, RevealedCollaboration } from '@/api/types';
import {
  emptyBar,
  FADED,
  mix,
  mixAngle,
  mixScenes,
  scaleTones,
  type Actor,
  type Bar,
  type Scene,
  type SceneEdge,
} from './scene';

/**
 * Un plan dit à quoi ressemble l'écran à chaque milliseconde. Il ne lit que
 * l'heure qu'on lui donne, donc on peut le jouer, le sauter ou le tester.
 */
export interface Plan {
  kind: 'rest' | 'glide' | 'opening' | 'reveal';
  /** En millisecondes. */
  duration: number;
  /** Toutes les scènes entre lesquelles le plan évolue : elles donnent la liste des auteurs à dessiner. */
  scenes: Scene[];
  sceneAt(time: number): Scene;
  progressAt(time: number): RevealProgress;
}

/** Ce que la liste et le bilan ont le droit de montrer. */
export interface RevealProgress {
  /** Les prédictions justes sont cochées jusqu'à cette année incluse. */
  confirmedUntil: number;
  /** Tout est révélé : le bilan et les collaborations non prédites s'affichent. */
  isComplete: boolean;
}

export const GLIDE = 350;
/** L'ouverture de l'application, puis celle de chaque nouveau chercheur, plus courte. */
export const FIRST_OPENING = 3_000;
export const NEXT_OPENING = 1_500;

const hiddenProgress: RevealProgress = { confirmedUntil: -Infinity, isComplete: false };
const fullProgress: RevealProgress = { confirmedUntil: Infinity, isComplete: true };

export function restPlan(scene: Scene, isRevealed: boolean): Plan {
  return {
    kind: 'rest',
    duration: 0,
    scenes: [scene],
    sceneAt: () => scene,
    progressAt: () => (isRevealed ? fullProgress : hiddenProgress),
  };
}

/** Changement de méthode ou d'année, ou retour en année T : tout glisse en même temps. */
export function glidePlan(from: Scene, to: Scene): Plan {
  return {
    kind: 'glide',
    duration: GLIDE,
    scenes: [from, to],
    sceneAt: (time) => (time >= GLIDE ? to : mixScenes(from, to, easeInOut(time / GLIDE))),
    progressAt: () => hiddenProgress,
  };
}

/** Le réseau se construit année par année, puis les prédictions apparaissent. */
export function openingPlan(profile: Profile, scene: Scene, maximum: number): Plan {
  const { firstYear, year } = profile;
  const yearCount = year - firstYear + 1;
  const scale = maximum / FIRST_OPENING;
  const building = Math.min(2_350, yearCount * 350) * scale;
  const appearing = 250 * scale;
  const predicting = 400 * scale;
  const duration = building + appearing + predicting;
  const startOf = (y: number) => ((Math.max(firstYear, y) - firstYear) / yearCount) * building;

  const arrivalYear = new Map(profile.collaborators.shown.map(({ id, firstYear: first }) => [id, first]));
  // Deux collaborateurs peuvent s'être connus avant : leur lien attend que tous deux soient là.
  const edgeYear = new Map(
    profile.edges.map(({ source, target, firstYear: first }) => [
      `${source}-${target}`,
      Math.max(first, arrivalYear.get(source)!, arrivalYear.get(target)!),
    ]),
  );

  return {
    kind: 'opening',
    duration,
    scenes: [scene],
    progressAt: () => hiddenProgress,
    sceneAt(time) {
      if (time >= duration) return scene;
      const predictions = easeOut(portion(time, building + appearing, predicting));
      const actors = new Map<number, Actor>();
      for (const actor of scene.actors.values()) {
        const first = arrivalYear.get(actor.id);
        const progress = first === undefined ? predictions : easeOut(portion(time, startOf(first), appearing));
        actors.set(actor.id, {
          ...actor,
          distance: first === undefined ? actor.distance : actor.distance * mix(0.75, 1, progress),
          tones: scaleTones(actor.tones, progress),
        });
      }
      const edges = new Map<string, SceneEdge>();
      for (const [key, edge] of scene.edges) {
        edges.set(key, { ...edge, presence: portion(time, startOf(edgeYear.get(key)!), appearing) });
      }
      const bars = new Map<number, Bar>();
      for (const [y, bar] of scene.timeline.bars) {
        bars.set(y, { ...bar, known: bar.known * easeOut(portion(time, startOf(y), appearing)) });
      }
      const cursor = mix(firstYear, year + 1, portion(time, 0, building));
      return { ...scene, actors, edges, timeline: { ...scene.timeline, cursor, bars } };
    },
  };
}

/** Durées de la révélation, en millisecondes. Elles ne dépendent pas du nombre de nouveautés. */
const CURSOR = 350;
const LIGHT = { start: 200, length: 400 };
const TRAVEL = { start: 650, length: 450 };
const CHECK = { start: 1_050, length: 200 };
const MISSED_AFTER_PREDICTED = 1_150;
const MISSED_ALONE = 350;
const MISSED_LENGTH = 450;
const EMPTY_YEAR = 400;
const PAUSE = 300;
const FADE = 400;

interface YearSchedule {
  year: number;
  start: number;
  end: number;
  predicted: RevealedCollaboration[];
  others: RevealedCollaboration[];
  /** Début de l'apparition des collaborations non prédites. */
  othersStart: number;
}

/**
 * La révélation : les années arrivent une par une, les prédictions justes
 * d'abord, le reste ensuite, puis les prédictions non confirmées s'estompent.
 *
 * `before` et `after` sont les deux écrans au repos. Les anciens collaborateurs
 * passent de l'un à l'autre une seule fois, à l'arrivée des premiers nouveaux.
 */
export function revealPlan(before: Scene, after: Scene, reveal: Reveal): Plan {
  const schedule = scheduleYears(reveal);
  const lastYear = schedule[schedule.length - 1];
  const duration = lastYear.end + FADE;
  const firstArrival = schedule.find(({ predicted, others }) => predicted.length + others.length > 0);
  const makingRoom = firstArrival
    ? firstArrival.start + (firstArrival.predicted.length > 0 ? TRAVEL.start : MISSED_ALONE)
    : lastYear.end;
  const turnOf = new Map(
    schedule.flatMap((entry) =>
      [entry.predicted, entry.others].flatMap((group) =>
        group.map(({ id }, index) => [id, { entry, index, count: group.length }] as const),
      ),
    ),
  );

  const actorAt = (id: number, time: number): Actor => {
    const from = before.actors.get(id);
    const to = after.actors.get(id);
    const turn = turnOf.get(id);

    if (from && to && turn) {
      // Prédiction juste : le trait se remplit, le sommet rejoint le premier cercle, la coche apparaît.
      const { start } = turn.entry;
      const reach = easeOut(staggered(time, start + LIGHT.start, LIGHT.length, turn));
      const travel = easeInOut(staggered(time, start + TRAVEL.start, TRAVEL.length, turn));
      const check = easeOut(staggered(time, start + CHECK.start, CHECK.length, turn));
      return {
        ...to,
        angle: mixAngle(from.angle, to.angle, travel),
        distance: mix(from.distance, to.distance, travel),
        size: mix(from.size, to.size, check),
        reach,
        tones: { predicted: 1 - check, confirmed: check },
        labels: { ...from.labels, ...to.labels },
      };
    }
    if (from && to) {
      // Ancien collaborateur, qui fait un peu de place ; ou prédiction qui s'estompe à la fin.
      const room = easeInOut(portion(time, makingRoom, TRAVEL.length));
      const fade = easeOut(portion(time, lastYear.end, FADE));
      return {
        ...to,
        angle: mixAngle(from.angle, to.angle, room),
        size: mix(from.size, to.size, room),
        tones: to.tones.predicted ? { predicted: mix(1, FADED, fade) } : to.tones,
      };
    }
    // Collaboration non prédite : elle apparaît sur place.
    const presence = turn ? easeOut(staggered(time, turn.entry.othersStart, MISSED_LENGTH, turn)) : 0;
    return { ...to!, tones: scaleTones(to!.tones, presence) };
  };

  return {
    kind: 'reveal',
    duration,
    scenes: [before, after],
    sceneAt(time) {
      if (time >= duration) return after;
      const ids = new Set([...before.actors.keys(), ...after.actors.keys()]);
      return {
        ...after,
        actors: new Map([...ids].map((id) => [id, actorAt(id, time)])),
        timeline: timelineAt(before, schedule, time),
      };
    },
    progressAt(time) {
      const ticked = schedule.filter(({ start }) => time >= start + CHECK.start).at(-1);
      return {
        confirmedUntil: time >= duration ? Infinity : (ticked?.year ?? -Infinity),
        isComplete: time >= duration,
      };
    },
  };
}

function scheduleYears(reveal: Reveal): YearSchedule[] {
  let time = 0;
  return reveal.revealedYears.map((year, i) => {
    const arrivals = reveal.collaborations.filter((collaboration) => collaboration.year === year);
    const predicted = arrivals.filter(({ status }) => status === 'predicted');
    const others = arrivals.filter(({ status }) => status !== 'predicted');
    const start = i === 0 ? 0 : time + PAUSE;
    const othersStart = start + (predicted.length > 0 ? MISSED_AFTER_PREDICTED : MISSED_ALONE);
    if (others.length > 0) time = othersStart + MISSED_LENGTH;
    else if (predicted.length > 0) time = start + CHECK.start + CHECK.length;
    else time = start + EMPTY_YEAR;
    return { year, start, end: time, predicted, others, othersStart };
  });
}

/** Les barres grandissent avec le graphe : rien n'annonce la suite avant son heure. */
function timelineAt(before: Scene, schedule: readonly YearSchedule[], time: number): Scene['timeline'] {
  const bars = new Map(before.timeline.bars);
  let { cursor } = before.timeline;
  for (const { year, start, predicted, others, othersStart } of schedule) {
    cursor += easeInOut(portion(time, start, CURSOR));
    const newcomers = others.filter(({ status }) => status === 'newcomer').length;
    const appearing = easeOut(portion(time, othersStart, MISSED_LENGTH));
    bars.set(year, {
      ...emptyBar,
      confirmed: predicted.length * easeOut(portion(time, start + LIGHT.start, LIGHT.length)),
      missed: (others.length - newcomers) * appearing,
      newcomer: newcomers * appearing,
    });
  }
  return { ...before.timeline, cursor, bars };
}

/** Part écoulée d'un intervalle, de 0 à 1. */
function portion(time: number, start: number, length: number): number {
  return Math.min(1, Math.max(0, (time - start) / length));
}

/**
 * Fait partir les éléments l'un après l'autre dans un intervalle fixe : à 3 ou
 * à 132, le dernier arrive toujours au même moment.
 */
function staggered(
  time: number,
  start: number,
  length: number,
  { index, count }: { index: number; count: number },
): number {
  const each = count > 1 ? length * 0.6 : length;
  const delay = count > 1 ? ((length - each) * index) / (count - 1) : 0;
  return portion(time, start + delay, each);
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
