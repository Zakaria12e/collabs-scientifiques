import type { Discoveries, Estimate, EvaluatedId, EvaluationResponse } from '@/api/types';
import { methods } from '@/api/methods';
import { formatShare } from '@/lib/format';

/** Une découverte telle qu'elle s'affiche : un chiffre, une phrase et les lignes du graphique. */
export interface DiscoveryText {
  key: string;
  figure: Estimate | string;
  unit: string;
  sentence: string;
  ids: EvaluatedId[];
}

/** « Attachement préférentiel » devient « l'attachement préférentiel » ; Katz reste Katz. */
export const inSentence = (name: string) => (name.startsWith('A') ? `l'${name[0].toLowerCase()}${name.slice(1)}` : name);

/** Part moyenne des nouvelles collaborations sans voisin commun. */
export const meanShare = ({ noCommonNeighbor }: Discoveries) =>
  noCommonNeighbor.reduce((sum, { share }) => sum + share, 0) / noCommonNeighbor.length;

/**
 * Met les découvertes en mots. Les chiffres viennent du serveur, et une
 * découverte que les résultats ne prouvent pas n'apparaît pas.
 */
export function describeDiscoveries({ discoveries, methods: named }: EvaluationResponse): DiscoveryText[] {
  const nameOf = (id: EvaluatedId) => named.find((method) => method.id === id)!.name;
  const neighborhood = methods.filter(({ usesNeighborhood }) => usesNeighborhood).map(({ id }) => id);
  const { hardToPredict, misleadingAuc, noCommonNeighbor, bestCompromise }: Discoveries = discoveries;
  const latest = noCommonNeighbor[noCommonNeighbor.length - 1];

  const texts: (DiscoveryText | null)[] = [
    {
      key: 'hard',
      figure: hardToPredict.bestSuccess,
      unit: 'succès@10',
      sentence:
        'Prédire est difficile : aucune méthode ne fait mieux, même parmi les chercheurs qui ont eu de nouvelles collaborations.',
      ids: hardToPredict.bestMethods,
    },
    misleadingAuc && {
      key: 'auc',
      figure: misleadingAuc.auc,
      unit: 'AUC',
      sentence: `Une bonne AUC peut mentir : ${inSentence(nameOf(misleadingAuc.id))} dépasse ici le voisinage, mais reste sous le hasard parmi les voisins des voisins en succès@10.`,
      ids: [misleadingAuc.id],
    },
    {
      key: 'distant',
      figure: formatShare(meanShare(discoveries)),
      unit: `en moyenne, ${formatShare(latest.share)} en ${latest.year}`,
      sentence:
        "des nouvelles collaborations n'ont aucun voisin commun : les quatre méthodes de voisinage ne peuvent pas les voir.",
      ids: neighborhood,
    },
    bestCompromise && {
      key: 'compromise',
      figure: bestCompromise.auc,
      unit: 'AUC',
      sentence: `${nameOf(bestCompromise.id)} est le meilleur compromis : cette AUC, et l'égalité en tête en succès@10.${bestCompromise.id === 'katz' ? ' Il compte aussi les marches de plus de 2 pas.' : ''}`,
      ids: [bestCompromise.id],
    },
  ];
  return texts.filter((text) => text !== null);
}
