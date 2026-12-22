import { describe, expect, it } from 'vitest';
import { describeMissed } from '../src/researcher/Summary';

describe('collaborations non prédites, dans le bilan', () => {
  it('s’accordent, et disent si elles étaient hors de portée', () => {
    expect(describeMissed(4, true)).toBe('4 collaborations non prédites, toutes sans voisin commun');
    expect(describeMissed(1, true)).toBe('1 collaboration non prédite, sans voisin commun');
    expect(describeMissed(4, false)).toBe('4 collaborations non prédites');
    expect(describeMissed(1, false)).toBe('1 collaboration non prédite');
  });
});
