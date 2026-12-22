import { describe, expect, it } from 'vitest';
import { loadHistory } from '../../server/src/graph/history';
import { rememberEigenvalue } from '../../server/src/graph/spectral';
import { predictors } from '../../server/src/predictors';
import { buildProfile } from '../../server/src/researchers/profile';
import { buildReveal } from '../../server/src/researchers/reveal';
import { boundsOf, spread, TURN } from '../src/researcher/circle';
import { computeLayout, type PlacedNode } from '../src/researcher/layout';
import { orderCollaborators } from '../src/researcher/order';
import { SUMMARY_CORNER } from '../src/researcher/Summary';
import { overlappingPairs, shapesOf, sizes } from './overlaps';

/** Les vraies données, sans serveur : la disposition doit tenir dans tous les cas. */
const history = loadHistory();
rememberEigenvalue(history.graphAtYear(2017), 152.96404372299983);
rememberEigenvalue(history.graphAtYear(2009), 67.88374668791664);

const cases = [
  { name: 'exemple', id: 18429, year: 2017 },
  { name: '382 collaborateurs', id: 23347, year: 2017 },
  { name: 'un seul collaborateur', id: 3, year: 2017 },
  { name: '229 collaborateurs en 2009', id: 29490, year: 2009 },
];
describe.each(cases)('disposition : $name', ({ id, year }) => {
  const past = history.pastOf(year);
  describe.each(predictors.map((predictor) => [predictor.id, predictor] as const))('%s', (_id, predictor) => {
    const profile = buildProfile(past, id, predictor);
    const reveal = buildReveal(history, year, id, predictor);

    it.each(sizes)('rien ne se chevauche en $width × $height', (size) => {
      const layouts = [null, reveal].map((shown) => computeLayout(profile, shown, size, SUMMARY_CORNER));
      for (const layout of layouts) {
        expect(overlappingPairs(layout)).toEqual([]);
        const nodes = [...layout.collaborators, ...layout.predictions, ...layout.arrivals];
        for (const box of nodes.flatMap(shapesOf).map(boundsOf)) {
          expect(box.left >= 0 && box.top >= 0 && box.right <= size.width && box.bottom <= size.height).toBe(true);
        }
      }
    });

    it('les prédictions de mêmes voisins communs restent côte à côte', () => {
      const { predictions } = computeLayout(profile, null, sizes[1]);
      const around = [...predictions].sort((a, b) => a.angle - b.angle).map(({ group }) => group);
      const changes = around.filter((group, i) => group !== around[(i + 1) % around.length]).length;
      const groupCount = new Set(around).size;
      expect(changes).toBe(groupCount === 1 ? 0 : groupCount);
    });

    it('la distance à l’écran est la distance dans le graphe', () => {
      const { center, rings, collaborators, predictions } = computeLayout(profile, null, sizes[0]);
      const distance = (node: PlacedNode) => Math.hypot(node.x - center.x, node.y - center.y);
      for (const node of collaborators) expect(distance(node)).toBeCloseTo(rings.first, 6);
      for (const node of predictions) {
        const expected = node.prediction.distance === 2 ? rings.second : rings.third!;
        expect(distance(node)).toBeCloseTo(expected, 6);
      }
    });

    it('après la révélation, chacun est représenté une seule fois', () => {
      const layout = computeLayout(profile, reveal, sizes[0]);
      const ids = [...layout.collaborators, ...layout.predictions, ...layout.arrivals].map((node) => node.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(layout.arrivals.length + layout.hiddenArrivals).toBe(reveal.collaborations.length);
      expect(layout.predictions).toHaveLength(reveal.predictionCount - reveal.correct);
    });
  });

  it('changer de méthode ne déplace pas les collaborateurs', () => {
    const [first, ...others] = predictors.map(
      (predictor) => computeLayout(buildProfile(past, id, predictor), null, sizes[0]).collaborators,
    );
    for (const other of others) expect(other).toEqual(first);
  });
});

describe('ordre des collaborateurs', () => {
  it('garde les groupes d’un seul tenant, du plus grand au plus petit', () => {
    const links = [[1, 5], [5, 9], [1, 9], [2, 6]].map(([source, target]) => ({ source, target }));
    const groups = orderCollaborators([1, 2, 5, 6, 7, 9], links);
    expect(groups.map((group) => [...group].sort())).toEqual([[1, 5, 9], [2, 6], [7]]);
  });

  it('ne mélange pas deux groupes reliés par un seul lien', () => {
    const clique = (ids: number[]) => ids.flatMap((a) => ids.filter((b) => a < b).map((b) => ({ source: a, target: b })));
    const links = [...clique([1, 3, 5, 7]), ...clique([2, 4, 6, 8]), { source: 7, target: 2 }];
    const [order] = orderCollaborators([1, 2, 3, 4, 5, 6, 7, 8], links);
    expect(new Set(order.slice(0, 4).map((id) => id % 2)).size).toBe(1);
  });
});

describe('écartement sur le cercle', () => {
  it('ne touche à rien s’il y a la place', () => {
    const angles = [0.5, 2, 4];
    spread(angles, [0.1, 0.1, 0.1]).forEach((angle, i) => expect(angle).toBeCloseTo(angles[i], 12));
  });

  it('écarte autour de la position voulue, même à cheval sur 0', () => {
    const [a, b, c] = spread([0, 0, 0], [0.2, 0.2, 0.2]);
    expect(a).toBeCloseTo(TURN - 0.2, 9);
    expect(Math.min(b, TURN - b)).toBeCloseTo(0, 9);
    expect(c).toBeCloseTo(0.2, 9);
  });

  it('se répartit sur tout le cercle quand la place manque', () => {
    const angles = spread([1, 1, 1, 1], [2, 2, 2, 2]).sort((x, y) => x - y);
    for (let i = 1; i < 4; i++) expect(angles[i] - angles[i - 1]).toBeCloseTo(TURN / 4, 9);
  });
});
