import { methods } from '@/api/methods';
import type { MethodId } from '@/api/types';
import { cn } from '@/lib/utils';
import { Formula, MathText } from './Formula';
import { formulas } from './formulas';
import type { Pair, Step } from './steps';

interface CalculationProps {
  method: MethodId;
  pair: Pair;
  steps: readonly Step[];
  /** L'étape en cours : les lignes suivantes gardent leur place, sans se montrer. */
  index: number;
  /** Ajoute les deux phrases d'explication. */
  isExplained?: boolean;
}

/** La formule, avec le terme en cours éclairé, puis le calcul ligne par ligne. */
export function Calculation({ method, pair, steps, index, isExplained = false }: CalculationProps) {
  const { name } = methods.find(({ id }) => id === method)!;
  const { latex, explanation } = formulas[method];
  return (
    <>
      <h1 className="text-title font-semibold">{name}</h1>
      <Formula latex={latex} lit={steps[index].terms} className="mt-4 text-[22px]" />
      {isExplained && (
        <p className="mt-4">
          <MathText>{explanation.join(' ')}</MathText>
        </p>
      )}
      <div className="mt-4 border-t border-line pt-3">
        <h2 className="font-medium">Pour la paire ({pair.join(', ')})</h2>
        <ol className="mt-1">
          {steps.map(({ row }, i) => (
            <li
              key={i}
              aria-hidden={i > index}
              className={cn(
                'flex items-center justify-between gap-3 py-1 text-[20px]',
                i > index && 'invisible',
                i < index && 'text-muted',
              )}
            >
              <Formula latex={row.label} />
              <Formula latex={row.value} className="shrink-0" />
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
