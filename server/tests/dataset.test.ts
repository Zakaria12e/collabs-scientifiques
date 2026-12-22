import { describe, expect, it } from 'vitest';
import { futureCollaborations } from '../src/evaluation/future.ts';
import { loadHistory } from '../src/graph/history.ts';
import { graphStatistics } from '../src/graph/statistics.ts';

const history = loadHistory();

/** Valeurs de contrôle de la section 4 du cahier des charges. */
describe('ogbl-collab à la fin de 2017', () => {
  const graph = history.graphAtYear(2017);
  const statistics = graphStatistics(graph);

  it('235 868 sommets et 967 632 arêtes', () => {
    expect(statistics.authorCount).toBe(235_868);
    expect(statistics.edgeCount).toBe(967_632);
  });

  it('degré moyen 8,205, médian 4, maximum 382', () => {
    expect(statistics.meanDegree).toBeCloseTo(8.205, 3);
    expect(statistics.medianDegree).toBe(4);
    expect(statistics.maxDegree).toBe(382);
  });

  it('621 composantes connexes, la plus grande de 232 865 auteurs', () => {
    expect(statistics.componentCount).toBe(621);
    expect(statistics.largestComponent).toBe(232_865);
  });

  it('94 313 paires actives en 2018-2019, dont 56 802 nouvelles (60,2 %)', () => {
    const { activePairCount, newPairs } = futureCollaborations(history, 2017);
    expect(activePairCount).toBe(94_313);
    expect(newPairs).toHaveLength(56_802);
    expect(newPairs.length / activePairCount).toBeCloseTo(0.602, 3);
  });

  it('32,7 % des nouvelles paires ont un voisin commun', () => {
    const { newPairs } = futureCollaborations(history, 2017);
    const close = newPairs.filter(([u, v]) => graph.commonNeighbors(u, v).length > 0);
    expect(close.length / newPairs.length).toBeCloseTo(0.327, 3);
  });
});

/**
 * En 2017, tous les auteurs sont présents. Ces deux années vérifient que les
 * absents ne sont pas comptés. Valeurs obtenues à part, avec scipy.
 */
describe.each([
  { year: 2005, authorCount: 91_486, edgeCount: 278_286, componentCount: 2_237, largestComponent: 79_077, maxDegree: 210 },
  { year: 2009, authorCount: 129_910, edgeCount: 436_439, componentCount: 1_883, largestComponent: 119_433, maxDegree: 229 },
])('ogbl-collab à la fin de $year', ({ year, ...expected }) => {
  it('coïncide avec scipy', () => {
    expect(graphStatistics(history.graphAtYear(year))).toMatchObject(expected);
  });
});
