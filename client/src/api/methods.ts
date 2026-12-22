import type { MethodId } from './types';

export const DEFAULT_METHOD: MethodId = 'aa';

/** Les 7 méthodes, dans l'ordre d'affichage. */
export const methods: readonly { id: MethodId; name: string; usesNeighborhood: boolean }[] = [
  { id: 'cn', name: 'Voisins communs', usesNeighborhood: true },
  { id: 'jaccard', name: 'Jaccard', usesNeighborhood: true },
  { id: 'aa', name: 'Adamic-Adar', usesNeighborhood: true },
  { id: 'ra', name: 'Allocation de ressources', usesNeighborhood: true },
  { id: 'pa', name: 'Attachement préférentiel', usesNeighborhood: false },
  { id: 'katz', name: 'Katz', usesNeighborhood: false },
  { id: 'ppr', name: 'PageRank personnalisé', usesNeighborhood: false },
];

export const isMethodId = (value: string | null): value is MethodId =>
  methods.some(({ id }) => id === value);
