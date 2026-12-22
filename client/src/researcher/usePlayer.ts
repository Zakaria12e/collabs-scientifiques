import { animate, useMotionValue, useReducedMotion, type MotionValue } from 'motion/react';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { Profile, Reveal } from '@/api/types';
import { computeLayout, type Layout, type Size } from './layout';
import {
  FIRST_OPENING,
  glidePlan,
  NEXT_OPENING,
  openingPlan,
  restPlan,
  revealPlan,
  type Plan,
  type RevealProgress,
} from './plans';
import { restScene } from './scene';

export interface Player {
  plan: Plan;
  /** L'horloge du plan en cours, en millisecondes. Tout le mouvement en dépend. */
  time: MotionValue<number>;
  isPlaying: boolean;
  progress: RevealProgress;
  /** Va directement à la dernière image. */
  finish: () => void;
}

/**
 * Choisit et joue l'animation qui mène à l'écran demandé.
 *
 * Une transition part toujours de ce qui est affiché à cet instant, donc on
 * peut changer d'avis pendant une animation.
 */
export function usePlayer(
  profile: Profile | undefined,
  reveal: Reveal | null,
  size: Size | null,
  corner: Size | null,
): { player: Player | null; layout: Layout | null } {
  const isInstant = useReducedMotion() ?? false;
  const time = useMotionValue(0);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const current = useRef<{ plan: Plan; profile: Profile; reveal: Reveal | null; size: Size } | null>(null);

  useLayoutEffect(() => {
    if (!profile || !size) return;
    const before = computeLayout(profile, null, size, corner);
    const after = reveal && computeLayout(profile, reveal, size, corner);
    const start = restScene(profile, before, null);
    const end = after ? restScene(profile, after, reveal) : start;

    const previous = current.current;
    const isNewResearcher = previous?.profile.id !== profile.id;
    let next: Plan;
    if (isInstant || (previous && !isNewResearcher && previous.size !== size)) {
      next = restPlan(end, reveal !== null);
    } else if (!previous || isNewResearcher) {
      next = openingPlan(profile, start, previous ? NEXT_OPENING : FIRST_OPENING);
    } else if (reveal && !previous.reveal) {
      next = revealPlan(start, end, reveal);
    } else {
      next = glidePlan(previous.plan.sceneAt(time.get()), end);
    }
    current.current = { plan: next, profile, reveal, size };
    setPlan(next);
    setLayout(after ?? before);
  }, [profile, reveal, size, corner, isInstant, time]);

  return { player: usePlayback(plan, time), layout };
}

/** Joue un plan sur l'horloge donnée, du début à la fin. */
export function usePlayback(plan: Plan | null, time: MotionValue<number>): Player | null {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState<RevealProgress>({ confirmedUntil: -Infinity, isComplete: false });

  useLayoutEffect(() => {
    if (!plan) return;
    const follow = (now: number) => {
      const reached = plan.progressAt(now);
      setProgress((known) =>
        known.confirmedUntil === reached.confirmedUntil && known.isComplete === reached.isComplete ? known : reached,
      );
    };
    const unsubscribe = time.on('change', follow);
    time.jump(plan.duration === 0 ? 1 : 0);
    follow(time.get());
    if (plan.duration === 0) {
      setIsPlaying(false);
      return unsubscribe;
    }
    setIsPlaying(true);
    const controls = animate(time, plan.duration, {
      duration: plan.duration / 1_000,
      ease: 'linear',
      onComplete: () => setIsPlaying(false),
    });
    return () => {
      controls.stop();
      unsubscribe();
    };
  }, [plan, time]);

  const finish = useCallback(() => {
    if (!plan) return;
    // `jump` arrête aussi l'animation en cours.
    time.jump(plan.duration);
    setIsPlaying(false);
  }, [plan, time]);

  return plan && { plan, time, isPlaying, progress, finish };
}
