import { describe, expect, it } from 'vitest';
import { loadHistory } from '../../server/src/graph/history';
import { predictors } from '../../server/src/predictors';
import { buildProfile } from '../../server/src/researchers/profile';
import { buildReveal } from '../../server/src/researchers/reveal';
import { overlaps } from '../src/researcher/circle';
import { computeLayout } from '../src/researcher/layout';
import { SUMMARY_CORNER } from '../src/researcher/Summary';
import { overlappingPairs, shapesOf, sizes } from './overlaps';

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

  it.each(sizes)('rien ne se chevauche, le bilan reste dégagé et les anciens restent en place, en $width × $height', { timeout: 60_000 }, (size) => {
    const summary = { left: 0, right: SUMMARY_CORNER.width, top: size.height - SUMMARY_CORNER.height, bottom: size.height };
    const failures = cases.flatMap(({ id, profile, reveal }) => {
      const layout = computeLayout(profile, reveal, size, SUMMARY_CORNER);
      const before = computeLayout(profile, null, size, SUMMARY_CORNER);
      const places = new Map(before.collaborators.map((node) => [node.id, node]));
      const shift = Math.max(...layout.collaborators.map(({ id: known, x, y }) => Math.hypot(x - places.get(known)!.x, y - places.get(known)!.y)));
      // Ailleurs que sur un cercle saturé, aucun ancien ne bouge. Quand il n'y a plus de place
      // entre 60 sommets, sur petit écran, ils se serrent : 83 px au pire, moins de 30 en général.
      const isCrowded = layout.collaborators.length + layout.arrivals.length > (size.width > 1_000 ? 60 : 35);
      const hasMoved = shift > (isCrowded ? 90 : 0);
      const nodes = [...layout.collaborators, ...layout.predictions, ...layout.arrivals];
      const hidesSummary = nodes.flatMap(shapesOf).some((shape) => overlaps(shape, summary));
      return [...overlappingPairs(layout), ...(hidesSummary ? ['bilan recouvert'] : []), ...(hasMoved ? [`un ancien a bougé de ${shift.toFixed()} px`] : [])].map((why) => `${id} : ${why}`);
    });
    expect(failures).toEqual([]);
  });
});
