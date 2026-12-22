const integer = new Intl.NumberFormat('fr-FR');
const precise = new Intl.NumberFormat('fr-FR', { minimumSignificantDigits: 3, maximumSignificantDigits: 3 });

export const formatInteger = (value: number) => integer.format(value);

/** Un score sert à classer : 3 chiffres significatifs suffisent, jamais de pourcentage. */
export const formatScore = (score: number) =>
  Number.isInteger(score) ? integer.format(score) : precise.format(score);

export const formatRank = (rank: number) => (rank === 1 ? '1er' : `${integer.format(rank)}e`);

/** « 1 collaborateur », « 3 collaborateurs ». Le pluriel s'obtient en ajoutant un s. */
export const count = (value: number, noun: string) =>
  `${integer.format(value)} ${value > 1 ? noun.split(' ').map((word) => `${word}s`).join(' ') : noun}`;
