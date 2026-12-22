import type { Estimate, EvaluatedId, EvaluationResponse, Results } from '@/api/types';
import { formatEstimate, formatInteger, formatShare } from '@/lib/format';

const measures: readonly { key: 'success' | 'precision' | 'auc'; name: string }[] = [
  { key: 'success', name: 'Succès@10, parmi les chercheurs qui ont eu de nouvelles collaborations' },
  { key: 'precision', name: 'Précision@10 : part de prédictions justes parmi les 10' },
  { key: 'auc', name: 'AUC' },
];

/**
 * La précision@10 est petite : avec 3 décimales, sa marge s'afficherait parfois
 * 0. Et sans aucune prédiction juste, la formule de la marge donne 0, ce qui
 * laisserait croire à une certitude : on le dit avec un mot.
 */
function cellOf(estimate: Estimate, key: 'success' | 'precision' | 'auc'): string {
  if (key !== 'precision') return formatEstimate(estimate);
  return estimate.value === 0 ? 'aucune juste' : formatEstimate(estimate, 4);
}

/** Tous les chiffres, sans en mettre aucun en valeur. */
export function ResultsTable({ evaluation }: { evaluation: EvaluationResponse }) {
  const { methods, epochs, average } = evaluation;
  const estimateOf = (results: Results, id: EvaluatedId, key: 'success' | 'precision' | 'auc'): Estimate =>
    results.methods.find((method) => method.id === id)![key];

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1080px] border-collapse text-right">
        <thead>
          <tr className="border-b border-line text-muted">
            <th className="py-2 text-left font-normal">Année T</th>
            {epochs.map(({ year }) => (
              <th key={year} className="py-2 pl-4 font-normal">
                {year}
              </th>
            ))}
            <th className="py-2 pl-4 font-normal">Moyenne</th>
          </tr>
        </thead>
        {measures.map(({ key, name }) => (
          <tbody key={key}>
            <tr>
              <th scope="rowgroup" colSpan={epochs.length + 2} className="pt-6 pb-2 text-left font-medium">
                {name}
              </th>
            </tr>
            {methods
              // La référence est un tirage de 10 candidats : l'AUC ne la concerne pas.
              .filter(({ id }) => key !== 'auc' || id !== 'random')
              .map(({ id, name: method }) => (
                <tr key={id} className={id === 'random' ? 'border-t border-line text-muted' : 'border-t border-line'}>
                  <th scope="row" className="py-1.5 text-left font-normal">
                    {method}
                  </th>
                  {epochs.map((epoch) => (
                    <td key={epoch.year} className="py-1.5 pl-4 whitespace-nowrap">
                      {cellOf(estimateOf(epoch, id, key), key)}
                    </td>
                  ))}
                  <td className="py-1.5 pl-4 whitespace-nowrap">{cellOf(estimateOf(average, id, key), key)}</td>
                </tr>
              ))}
          </tbody>
        ))}
        <tbody>
          <tr>
            <th scope="rowgroup" colSpan={epochs.length + 2} className="pt-6 pb-2 text-left font-medium">
              Données
            </th>
          </tr>
          {[
            {
              name: 'Chercheurs testés, sur ceux qui remplissent les conditions',
              cell: (e: (typeof epochs)[number]) => `${formatInteger(e.authorCount)} sur ${formatInteger(e.eligibleAuthorCount)}`,
            },
            { name: 'Nouvelles collaborations', cell: (e: (typeof epochs)[number]) => formatInteger(e.newPairCount) },
            {
              name: 'Dont sans aucun voisin commun',
              cell: (e: (typeof epochs)[number]) => formatShare(1 - e.newPairsWithCommonNeighbor / e.newPairCount),
            },
          ].map(({ name, cell }) => (
            <tr key={name} className="border-t border-line">
              <th scope="row" className="py-1.5 text-left font-normal">
                {name}
              </th>
              {epochs.map((epoch) => (
                <td key={epoch.year} className="py-1.5 pl-4 whitespace-nowrap">
                  {cell(epoch)}
                </td>
              ))}
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
