/** Les années T que la frise permet de choisir. */
export const FIRST_YEAR = 2005;
export const LAST_YEAR = 2017;

export const TIMELINE: readonly number[] = Array.from(
  { length: LAST_YEAR - FIRST_YEAR + 1 },
  (_, i) => FIRST_YEAR + i,
);
