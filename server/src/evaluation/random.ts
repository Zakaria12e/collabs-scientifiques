/** Donne un nombre pseudo-aléatoire dans [0, 1[ à chaque appel. */
export type Random = () => number;

/**
 * Générateur mulberry32. La même graine donne toujours la même suite, ce qui
 * rend chaque tirage reproductible. `Math.random` ne le permet pas.
 */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Un entier tiré uniformément entre 0 et bound - 1. */
export function randomInteger(random: Random, bound: number): number {
  return Math.floor(random() * bound);
}

/**
 * Tire `count` éléments distincts, sans remise. Chaque sous-ensemble a la même
 * chance de sortir (mélange de Fisher-Yates, arrêté après `count` échanges).
 */
export function sample<T>(items: readonly T[], count: number, random: Random): T[] {
  if (count > items.length) {
    throw new Error(`Impossible de tirer ${count} éléments parmi ${items.length}.`);
  }
  const pool = items.slice();
  for (let i = 0; i < count; i++) {
    const j = i + randomInteger(random, pool.length - i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
