import type { TrialSummary, TrialTotals } from '@/api/types';
import { count } from '@/lib/format';

/**
 * Le total de la session. Les deux lignes ne sont jamais additionnées : les cas
 * réussis sont choisis exprès, ils ne mesurent rien.
 */
export function Counters({ trials }: { trials: TrialSummary | undefined }) {
  if (!trials || trials.random.count + trials.success.count === 0) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-note text-muted">
      <Line name="Au hasard" totals={trials.random} />
      <Line name="Cas réussis" totals={trials.success} />
    </dl>
  );
}

function Line({ name, totals }: { name: string; totals: TrialTotals }) {
  if (totals.count === 0) return null;
  return (
    <>
      <dt>{name}</dt>
      <dd className="text-right">
        {totals.correct} sur {totals.predictionCount} en {count(totals.count, 'révélation')}
      </dd>
    </>
  );
}
