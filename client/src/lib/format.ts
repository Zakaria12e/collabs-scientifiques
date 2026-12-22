const integer = new Intl.NumberFormat('fr-FR');
const precise = new Intl.NumberFormat('fr-FR', { minimumSignificantDigits: 3, maximumSignificantDigits: 3 });

export const formatInteger = (value: number) => integer.format(value);

/** Un score sert à classer : 3 chiffres significatifs suffisent, jamais de pourcentage. */
export const formatScore = (score: number) =>
  Number.isInteger(score) ? integer.format(score) : precise.format(score);

const withDecimals = (digits: number) =>
  new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const decimals = withDecimals(3);
const fineDecimals = withDecimals(4);
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent' });

export const formatMeasure = (value: number) => decimals.format(value);

/** Une mesure ne s'affiche jamais sans sa marge d'erreur. */
export function formatEstimate({ value, margin }: { value: number; margin: number }, digits: 3 | 4 = 3): string {
  const { format } = digits === 3 ? decimals : fineDecimals;
  return `${format(value)} ± ${format(margin)}`;
}

export const formatShare = (share: number) => percent.format(share);

export const formatRank = (rank: number) => (rank === 1 ? '1er' : `${integer.format(rank)}e`);

/** « 1 collaborateur », « 3 collaborateurs ». Le pluriel s'obtient en ajoutant un s. */
export const count = (value: number, noun: string) =>
  `${integer.format(value)} ${value > 1 ? noun.split(' ').map((word) => `${word}s`).join(' ') : noun}`;
