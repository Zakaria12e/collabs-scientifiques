import { describe, expect, it } from 'vitest';
import { loadHistory } from '../../server/src/graph/history';
import { predictors } from '../../server/src/predictors';
import { buildProfile } from '../../server/src/researchers/profile';
import { buildReveal } from '../../server/src/researchers/reveal';
import { overlaps } from '../src/researcher/circle';
import { computeLayout } from '../src/researcher/layout';
import { SUMMARY_CORNER } from '../src/researcher/Summary';
import { boxesOf, overlappingPairs, sizes } from './overlaps';

/**
 * Quelques chercheurs choisis à la main ne suffisent pas : d'autres placent
 * leurs prédictions ailleurs. On en vérifie 600, pris parmi ceux dont la
 * révélation montre quelque chose.
 */
const history = loadHistory();
const adamicAdar = predictors.find(({ id }) => id === 'aa')!;

describe.each([2009, 2017])('300 chercheurs en %i', (year) => {
  const past = history.pastOf(year);
  const chosen: number[] = [];
  for (let id = 7; chosen.length < 300; id = (id + 7_919) % history.authorCount) {
    if (past.graph.isPresent(id) && history.collaborationsBetween(id, year + 1, year + 2).length > 2) chosen.push(id);
  }
  const cases = chosen.map((id) => ({
    id,
    profile: buildProfile(past, id, adamicAdar),
    reveal: buildReveal(history, year, id, adamicAdar),
  }));

  it.each(sizes)('rien ne se chevauche, et le bilan reste dégagé en $width × $height', { timeout: 60_000 }, (size) => {
    const summary = { left: 0, right: SUMMARY_CORNER.width, top: size.height - SUMMARY_CORNER.height, bottom: size.height };
    const failures = cases.flatMap(({ id, profile, reveal }) => {
      const layout = computeLayout(profile, reveal, size, SUMMARY_CORNER);
      const nodes = [...layout.collaborators, ...layout.predictions, ...layout.arrivals];
      const hidesSummary = nodes.flatMap(boxesOf).some((box) => overlaps(box, summary));
      return [...overlappingPairs(layout), ...(hidesSummary ? ['bilan recouvert'] : [])].map((why) => `${id} : ${why}`);
    });
    expect(failures).toEqual([]);
  });
});
