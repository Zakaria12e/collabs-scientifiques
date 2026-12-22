import { predictors } from '@engine/predictors/index';
import type { MethodId } from './types';

export const DEFAULT_METHOD: MethodId = 'aa';

/** Les 7 méthodes du moteur, dans l'ordre d'affichage. */
export const methods = predictors.map(({ id, name, notion }) => ({
  id,
  name,
  notion,
  usesNeighborhood: notion === 'Voisinage',
}));

export const isMethodId = (value: string | null): value is MethodId =>
  methods.some(({ id }) => id === value);
