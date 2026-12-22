import { NOT_A_CANDIDATE } from './candidates.ts';

/** Graine fixe du départage des ex æquo. */
const TIE_SEED = 20171231;

/**
 * Arrondit un score à environ 7 chiffres significatifs avant de le comparer.
 *
 * Deux paires de même score exact peuvent différer sur le dernier bit, car
 * leurs sommes n'ont pas été faites dans le même ordre. Sans arrondi, ce bruit
 * de calcul départagerait des ex æquo à la place du hasard.
 */
export const comparableScore = Math.fround;

/**
 * Un nombre pseudo-aléatoire attaché à la paire (u, v), pour départager les ex
 * æquo. Il ne dépend que de la graine et de la paire : le même départage
 * revient à chaque calcul, quel que soit l'ordre de parcours.
 */
export function tieBreaker(u: number, v: number): number {
  let hash = TIE_SEED;
  for (const value of [u, v]) {
    hash = Math.imul(hash ^ value, 0x9e3779b1);
    hash ^= hash >>> 15;
    hash = Math.imul(hash, 0x85ebca6b);
    hash ^= hash >>> 13;
  }
  return hash >>> 0;
}

interface Ranked {
  score: number;
  tie: number;
}

/** L'ordre du classement : meilleur score d'abord, puis départage. */
function isBefore(a: Ranked, b: Ranked): boolean {
  return a.score > b.score || (a.score === b.score && a.tie > b.tie);
}

export interface Prediction {
  author: number;
  score: number;
}

/**
 * Les `count` meilleurs candidats de u, du meilleur au moins bon.
 *
 * Un score nul veut dire que rien ne rapproche les deux auteurs : on ne le
 * propose pas. Il peut donc y avoir moins de `count` prédictions.
 */
export function topPredictions(scores: Float64Array, u: number, count: number): Prediction[] {
  const best: (Ranked & { author: number })[] = [];
  for (let v = 0; v < scores.length; v++) {
    const score = comparableScore(scores[v]);
    if (score <= 0) continue;
    if (best.length === count && score < best[count - 1].score) continue;

    // Insertion à sa place dans une liste courte, toujours triée.
    const candidate = { author: v, score, tie: tieBreaker(u, v) };
    let place = best.length;
    while (place > 0 && isBefore(candidate, best[place - 1])) place--;
    if (place === count) continue;
    best.splice(place, 0, candidate);
    if (best.length > count) best.pop();
  }
  return best.map(({ author }) => ({ author, score: scores[author] }));
}

export interface Placement {
  /** 1 + le nombre de candidats de meilleur score. */
  rank: number;
  /** Nombre de candidats qui ont ce score, celui-ci compris. */
  tiedCount: number;
}

/**
 * La place de v parmi tous les candidats de u. Les ex æquo partagent le même
 * rang : le départage choisit qui est affiché, il ne rend personne meilleur.
 *
 * Elle vaut `null` si v n'est pas un candidat ou si son score est nul : la
 * méthode n'a alors aucune raison de le proposer.
 */
export function placementOf(scores: Float64Array, v: number): Placement | null {
  const target = comparableScore(scores[v]);
  if (target <= 0) return null;
  let better = 0;
  let tiedCount = 0;
  for (let w = 0; w < scores.length; w++) {
    const score = comparableScore(scores[w]);
    if (score > target) better++;
    else if (score === target) tiedCount++;
  }
  return { rank: better + 1, tiedCount };
}

/** Nombre d'auteurs qu'on peut proposer. */
export function candidateCount(scores: Float64Array): number {
  let count = 0;
  for (const score of scores) if (score !== NOT_A_CANDIDATE) count++;
  return count;
}
