import { describe, expect, it } from 'vitest';
import { loadHistory } from '../../server/src/graph/history';
import { predictors } from '../../server/src/predictors';
import { buildProfile } from '../../server/src/researchers/profile';
import { buildReveal } from '../../server/src/researchers/reveal';
import { START_RESEARCHER } from '../src/pages/start';
import { normalize, TURN } from '../src/researcher/circle';
import { computeLayout } from '../src/researcher/layout';
import { FIRST_OPENING, glidePlan, NEXT_OPENING, openingPlan, revealPlan, type Plan } from '../src/researcher/plans';
import { restScene, type Scene } from '../src/researcher/scene';
import { SUMMARY_CORNER } from '../src/researcher/Summary';

const history = loadHistory();
const adamicAdar = predictors.find(({ id }) => id === 'aa')!;
const size = { width: 1540, height: 960 };

function stage(id: number, year = 2017) {
  const profile = buildProfile(history.pastOf(year), id, adamicAdar);
  const reveal = buildReveal(history, year, id, adamicAdar);
  const before = restScene(profile, computeLayout(profile, null, size, SUMMARY_CORNER), null);
  const after = restScene(profile, computeLayout(profile, reveal, size, SUMMARY_CORNER), reveal);
  return { profile, reveal, before, after, plan: revealPlan(before, after, reveal) };
}

const turned = (a: number, b: number) => {
  const turn = normalize(b - a);
  return Math.min(turn, TURN - turn);
};
const yearsOf = ({ timeline }: Scene) =>
  [...timeline.bars].filter(([, bar]) => bar.confirmed + bar.missed + bar.newcomer > 1e-9).map(([year]) => year);

describe('chercheur de départ', () => {
  it('remplit toutes les conditions demandées', () => {
    const { profile, reveal } = stage(START_RESEARCHER);
    const missed = reveal.collaborations.filter(({ status }) => status !== 'predicted');
    expect(profile.collaborators.total).toBeGreaterThanOrEqual(8);
    expect(profile.collaborators.total).toBeLessThanOrEqual(20);
    expect(new Set(profile.predictions.map(({ score }) => score)).size).toBeGreaterThanOrEqual(5);
    expect(reveal.correct).toBeGreaterThanOrEqual(3);
    expect(missed.length).toBeLessThanOrEqual(6);
    for (const year of [2018, 2019]) expect(reveal.collaborations.some((c) => c.year === year)).toBe(true);
  });
});

describe('ouverture', () => {
  it.each([[START_RESEARCHER], [23347], [3], [18429]])('dure 3 s au plus, et finit sur l’écran au repos : %i', (id) => {
    const { profile, before } = stage(id);
    const plan = openingPlan(profile, before, FIRST_OPENING);
    expect(plan.duration).toBeLessThanOrEqual(3_000);
    expect(openingPlan(profile, before, NEXT_OPENING).duration).toBeLessThanOrEqual(1_500);
    expect(plan.sceneAt(plan.duration)).toBe(before);
  });

  it('montre chaque collaborateur l’année de leur premier article, pas avant', () => {
    const { profile, before } = stage(START_RESEARCHER);
    const plan = openingPlan(profile, before, FIRST_OPENING);
    for (let time = 0; time <= plan.duration; time += 20) {
      const { actors, timeline } = plan.sceneAt(time);
      for (const { id, firstYear } of profile.collaborators.shown) {
        if (actors.get(id)!.tones.known! > 0) expect(timeline.cursor).toBeGreaterThanOrEqual(firstYear);
      }
    }
  });
});

// 104527 : 132 nouveautés. 3 : aucune. 18429 : aucune en 2018. 3840 en 2009 : de nouveaux auteurs.
const cases: [string, number, number][] = [
  ['départ', START_RESEARCHER, 2017],
  ['132 nouveautés', 104527, 2017],
  ['382 collaborateurs', 23347, 2017],
  ['rien en 2018', 18429, 2017],
  ['aucune nouveauté', 3, 2017],
  ['nouveaux auteurs', 3840, 2009],
];

describe.each(cases)('révélation : %s', (_name, id, year) => {
  const { reveal, before, after, plan } = stage(id, year);

  it('part de l’écran avant et arrive exactement à l’écran après', () => {
    expect(plan.sceneAt(plan.duration)).toBe(after);
    const start = plan.sceneAt(0);
    for (const actor of before.actors.values()) {
      const shown = start.actors.get(actor.id)!;
      expect(turned(shown.angle, actor.angle)).toBeCloseTo(0, 9);
      expect(shown.distance).toBeCloseTo(actor.distance, 9);
    }
    // Juste avant la fin, l'image est déjà presque la dernière : pas de saut.
    const almost = plan.sceneAt(plan.duration - 1);
    for (const actor of after.actors.values()) {
      const shown = almost.actors.get(actor.id)!;
      expect(turned(shown.angle, actor.angle) * actor.distance).toBeLessThan(0.5);
      expect(Math.abs(shown.distance - actor.distance)).toBeLessThan(0.5);
      for (const [tone, value] of Object.entries(actor.tones)) {
        expect(shown.tones[tone as 'known'] ?? 0).toBeCloseTo(value, 1);
      }
    }
  });

  it('dure environ 4 s au plus, quel que soit le nombre de nouveautés', () => {
    expect(plan.duration).toBeLessThanOrEqual(4_000);
  });

  it('ne laisse rien voir d’une année avant que le curseur ne l’atteigne', () => {
    for (let time = 0; time < plan.duration; time += 10) {
      const scene = plan.sceneAt(time);
      const { confirmedUntil, isComplete } = plan.progressAt(time);
      expect(isComplete).toBe(false);
      const reached = Math.ceil(scene.timeline.cursor) - 1;
      expect(Math.max(year, ...yearsOf(scene))).toBeLessThanOrEqual(Math.max(year, reached));
      expect(Math.max(year, confirmedUntil)).toBeLessThanOrEqual(Math.max(year, reached));
      for (const arrival of reveal.collaborations) {
        const actor = scene.actors.get(arrival.id);
        const { confirmed = 0, missed = 0, newcomer = 0 } = actor?.tones ?? {};
        if (confirmed + missed + newcomer + (actor?.reach ?? 0) > 0) expect(arrival.year).toBeLessThanOrEqual(reached);
      }
    }
  });

  it('ne met jamais un sommet hors de son cercle, sauf pendant qu’il le rejoint', () => {
    const { first, second, third } = after.rings;
    for (let time = 0; time <= plan.duration; time += 50) {
      for (const { distance } of plan.sceneAt(time).actors.values()) {
        expect(distance).toBeGreaterThanOrEqual(first - 1e-6);
        expect(distance).toBeLessThanOrEqual(Math.max(second, third) + 1e-6);
      }
    }
  });

  it('ne déplace aucun ancien collaborateur', () => {
    for (const actor of before.actors.values()) {
      if (actor.tones.known) expect(after.actors.get(actor.id)).toEqual(actor);
    }
  });
});

describe('déroulement', () => {
  const { plan, reveal } = stage(START_RESEARCHER);
  const firstTime = (test: (scene: Scene) => boolean) => {
    for (let time = 0; time <= plan.duration; time += 5) if (test(plan.sceneAt(time))) return time;
    throw new Error('Jamais atteint.');
  };
  const some = (tone: 'confirmed' | 'missed', year: number) => (scene: Scene) =>
    reveal.collaborations.some((c) => c.year === year && (scene.actors.get(c.id)?.tones[tone] ?? 0) > 0.01);

  it('montre les justes avant les manquées, et 2018 avant 2019', () => {
    const order = [some('confirmed', 2018), some('missed', 2018), some('confirmed', 2019), some('missed', 2019)].map(firstTime);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('remplit le trait avant de déplacer le sommet, et coche en arrivant', () => {
    const { id } = reveal.collaborations.find(({ status }) => status === 'predicted')!;
    const { first, second } = plan.sceneAt(0).rings;
    const filled = firstTime((scene) => scene.actors.get(id)!.reach > 0.99);
    expect(plan.sceneAt(filled - 5).actors.get(id)!.distance).toBeGreaterThan(second * 0.98);
    const checked = firstTime((scene) => scene.actors.get(id)!.tones.confirmed! > 0.5);
    expect(plan.sceneAt(checked).actors.get(id)!.distance).toBeLessThan(first * 1.02);
  });

  it('passe plus vite sur une année sans nouveauté', () => {
    expect(stage(18429).plan.duration).toBeLessThan(stage(START_RESEARCHER).plan.duration - 900);
    expect(stage(3).plan.duration).toBeLessThan(1_600);
  });
});

describe('glissement', () => {
  it('part de l’image affichée, même au milieu d’une révélation', () => {
    const { plan, before } = stage(START_RESEARCHER);
    for (const time of [0, 300, 900, 1_700, 2_600, 3_600]) {
      const shown = plan.sceneAt(time);
      const back: Plan = glidePlan(shown, before);
      const start = back.sceneAt(0);
      for (const actor of shown.actors.values()) {
        expect(turned(start.actors.get(actor.id)!.angle, actor.angle)).toBeCloseTo(0, 9);
        expect(start.actors.get(actor.id)!.distance).toBeCloseTo(actor.distance, 9);
      }
      expect(back.sceneAt(back.duration)).toBe(before);
    }
  });
});
