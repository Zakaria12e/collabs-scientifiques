import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { Pair, Step } from './steps';
import { ToyGraph } from './ToyGraph';
import { typicalWalk } from './walks';

/** Le graphe d'une étape, avec le choix de la marche à montrer quand il y en a. */
export function StepGraph({
  size,
  pair,
  step,
  walksHeight,
  picking,
  onPick,
}: {
  size: { width: number; height: number };
  pair: Pair;
  step: Step;
  /** Place gardée sous le graphe pour la liste des marches. La même à toutes les étapes, pour que rien ne bouge. */
  walksHeight: number;
  picking: number | null;
  onPick: (vertex: number) => void;
}) {
  const { walks } = step.focus;
  // Le choix ne vaut que pour cette étape : à la suivante, on repart d'une marche typique.
  const [choice, setChoice] = useState<{ step: Step; index: number } | null>(null);
  const shown = choice?.step === step ? choice.index : typicalWalk(walks);
  const setShown = (index: number) => setChoice({ step, index });

  return (
    <div className="flex h-full flex-col">
      <ToyGraph
        size={{ width: size.width, height: size.height - walksHeight }}
        pair={pair}
        focus={step.focus}
        walk={walks[shown] ?? null}
        picking={picking}
        onPick={onPick}
      />
      {walks.length > 0 && picking === null && (
        <ul className="mx-auto flex max-w-[740px] flex-wrap content-end justify-center gap-1 px-6 pb-5" style={{ height: walksHeight }} aria-label="Marches de cette longueur">
          {walks.map((walk, i) => (
            <li key={walk.join('-')}>
              <button
                type="button"
                aria-pressed={i === shown}
                className={cn(
                  'rounded-sm border px-2.5 py-1 whitespace-nowrap',
                  i === shown ? 'border-ink text-ink' : 'border-line text-muted hover:text-ink',
                )}
                onClick={() => setShown(i)}
                onMouseEnter={() => setShown(i)}
              >
                {walk.join(' → ')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
