import type { TrialSummary, TrialTotals } from '@/api/types';
import { count } from '@/lib/format';

interface CountersProps {
  trials: TrialSummary | undefined;
  onReset: () => void;
}

/**
 * Le total de la session. Les deux lignes ne sont jamais additionnées : les cas
 * réussis sont choisis exprès, ils ne mesurent rien.
 */
export function Counters({ trials, onReset }: CountersProps) {
  if (!trials || trials.random.count + trials.success.count === 0) return null;
  return (
    <div className="text-note text-muted">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4">
        <Line name="Au hasard" totals={trials.random} />
        <Line name="Cas réussis" totals={trials.success} />
      </dl>
      <button type="button" className="mt-1 underline underline-offset-4 hover:text-ink" onClick={onReset}>
        Remettre à zéro
      </button>
    </div>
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
