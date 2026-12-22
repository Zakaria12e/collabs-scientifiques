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
  const best: { author: number; score: number; tie: number }[] = [];
  for (let v = 0; v < scores.length; v++) {
    const score = comparableScore(scores[v]);
    if (score <= 0) continue;
    if (best.length === count && score < best[count - 1].score) continue;

    // Insertion à sa place dans une liste courte, toujours triée.
    const tie = tieBreaker(u, v);
    let place = best.length;
    while (
      place > 0 &&
      (best[place - 1].score < score || (best[place - 1].score === score && best[place - 1].tie < tie))
    ) {
      place--;
    }
    if (place === count) continue;
    best.splice(place, 0, { author: v, score, tie });
    if (best.length > count) best.pop();
  }
  return best.map(({ author }) => ({ author, score: scores[author] }));
}
