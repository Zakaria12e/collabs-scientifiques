import { adamicAdar } from './adamicAdar.ts';
import { commonNeighbors } from './commonNeighbors.ts';
import { jaccard } from './jaccard.ts';
import { katz } from './katz.ts';
import { personalizedPageRank } from './personalizedPageRank.ts';
import { preferentialAttachment } from './preferentialAttachment.ts';
import type { Predictor } from './predictor.ts';
import { resourceAllocation } from './resourceAllocation.ts';

export type { MethodId, Predictor } from './predictor.ts';

/**
 * Les 7 méthodes définies par une formule, dans l'ordre d'affichage.
 * Leurs scores servent aussi de variables au modèle appris.
 */
export const formulaPredictors: readonly Predictor[] = [
  commonNeighbors,
  jaccard,
  adamicAdar,
  resourceAllocation,
  preferentialAttachment,
  katz,
  personalizedPageRank,
];
