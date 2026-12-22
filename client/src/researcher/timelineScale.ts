/** Les années que l'API accepte. Les données vont jusqu'à deux ans après la dernière. */
export const FIRST_YEAR = 2005;
export const LAST_YEAR = 2017;
export const HORIZON = 2;

/** Largeur minimale d'une année qu'on peut choisir : assez pour écrire « 2017 » en 14 px. */
const MIN_COLUMN = 46;
/** Largeur de la coupure entre les deux échelles. */
export const BREAK_WIDTH = 36;

export interface TimelineScale {
  years: number[];
  /** Première année qu'on peut choisir. */
  firstChoice: number;
  widthOf(year: number): number;
  /** Abscisse du bord gauche d'une année. Accepte une année décimale, pendant une animation. */
  leftOf(year: number): number;
  /** Abscisse de la coupure, ou `null` si toutes les années ont la même largeur. */
  breakLeft: number | null;
}

/**
 * La frise commence à la première publication. Pour les longues carrières, les
 * années antérieures à 2005 sont resserrées, et une coupure sépare les deux
 * échelles.
 */
export function timelineScale(firstYear: number, width: number): TimelineScale {
  const years = Array.from({ length: LAST_YEAR + HORIZON - firstYear + 1 }, (_, i) => firstYear + i);
  const firstChoice = Math.max(FIRST_YEAR, firstYear);
  const early = firstChoice - firstYear;
  const late = years.length - early;
  const hasBreak = early > 0 && width / years.length < MIN_COLUMN;
  const lateWidth = hasBreak ? Math.min(MIN_COLUMN, (width - BREAK_WIDTH) / late) : width / years.length;
  const earlyWidth = hasBreak ? Math.max(4, (width - BREAK_WIDTH - late * lateWidth) / early) : lateWidth;
  const lateLeft = early * earlyWidth + (hasBreak ? BREAK_WIDTH : 0);

  return {
    years,
    firstChoice,
    widthOf: (year) => (year < firstChoice ? earlyWidth : lateWidth),
    leftOf: (year) =>
      year < firstChoice ? (year - firstYear) * earlyWidth : lateLeft + (year - firstChoice) * lateWidth,
    breakLeft: hasBreak ? early * earlyWidth : null,
  };
}
