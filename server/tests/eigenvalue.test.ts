import { describe, expect, it } from 'vitest';
import { loadHistory } from '../src/graph/history.ts';
import { largestEigenvalue } from '../src/graph/spectral.ts';

/**
 * λ₁ pour chaque année de la frise. La valeur de 2017 vient du cahier des
 * charges ; les autres ont été obtenues à part, avec scipy.
 */
describe('plus grande valeur propre λ₁', () => {
  const history = loadHistory();

  it.each([
    [2005, 63.048359],
    [2006, 63.04836],
    [2007, 63.04836],
    [2008, 63.048365],
    [2009, 67.883747],
    [2010, 67.893276],
    [2011, 69.661734],
    [2012, 80.33127],
    [2013, 80.662712],
    [2014, 80.663201],
    [2015, 80.883887],
    [2016, 141.330004],
    [2017, 152.964],
  ])('%i : %d', { timeout: 60_000 }, (year, expected) => {
    expect(largestEigenvalue(history.graphAtYear(year))).toBeCloseTo(expected, 3);
  });
});
