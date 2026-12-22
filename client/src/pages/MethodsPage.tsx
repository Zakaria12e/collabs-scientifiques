import { toyGraph } from '@engine/graph/toyGraph';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DEFAULT_METHOD, isMethodId, methods } from '@/api/methods';
import type { MethodId } from '@/api/types';
import { Navigation } from '@/components/Navigation';
import { Button } from '@/components/ui/button';
import { useSize } from '@/lib/useSize';
import { cn } from '@/lib/utils';
import { Formula, MathText } from '@/methods/Formula';
import { formulas } from '@/methods/formulas';
import { pairs, stepsFor, type Pair, type Step } from '@/methods/steps';
import { ToyGraph } from '@/methods/ToyGraph';
import { typicalWalk } from '@/methods/walks';

const START_PAIR: Pair = [1, 4];
/** Aucun voisin commun : les méthodes de voisinage n'ont rien à dire. */
const DISTANT_PAIR: Pair = [1, 5];

const notions = [...new Set(methods.map(({ notion }) => notion))];
const isSame = (a: Pair, b: Pair) => a[0] === b[0] && a[1] === b[1];

export default function MethodsPage() {
  const [search, setSearch] = useSearchParams();
  const requested = search.get('methode');
  const method = isMethodId(requested) ? requested : DEFAULT_METHOD;
  const pair = pairs.find((candidate) => candidate.join('-') === search.get('paire')) ?? START_PAIR;
  const show = (next: { method?: MethodId; pair?: Pair }) => {
    // Sans attendre : sinon une flèche pressée juste après agirait encore sur l'ancien calcul.
    setSearch(
      { methode: next.method ?? method, paire: (next.pair ?? pair).join('-') },
      { replace: true, flushSync: true },
    );
    setIndex(0);
    setPicking(null);
    setRefusal(null);
  };

  const [index, setIndex] = useState(0);
  const steps = useMemo(() => stepsFor(method, pair), [method, pair]);
  const step = steps[Math.min(index, steps.length - 1)];
  // On part toujours de l'étape la plus récente : deux pressions rapides comptent pour deux.
  const move = (direction: 1 | -1) =>
    setIndex((current) => Math.max(0, Math.min(steps.length - 1, current + direction)));
  useArrowKeys(move);

  const [picking, setPicking] = useState<number | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const pick = (vertex: number) => {
    if (picking === null || picking === vertex) {
      setPicking(picking === vertex ? null : vertex);
      setRefusal(null);
    } else if (toyGraph.hasEdge(picking, vertex)) {
      setRefusal(`${picking} et ${vertex} sont déjà reliés : il n'y a rien à prédire.`);
    } else {
      show({ pair: picking < vertex ? [picking, vertex] : [vertex, picking] });
    }
  };

  const [graphRef, size] = useSize();
  const { name } = methods.find(({ id }) => id === method)!;
  const { latex, explanation } = formulas[method];

  return (
    <div className="min-h-full wide:grid wide:h-full wide:grid-cols-[1fr_380px] wide:grid-rows-[1fr_120px]">
      <main className="flex min-h-0 min-w-0 flex-col wide:flex-row">
        <div className="flex w-[264px] shrink-0 flex-col p-6 max-wide:w-full wide:p-8 wide:pr-0">
          <Navigation />
          <div className="mt-6 space-y-3">
            {notions.map((notion) => (
              <section key={notion} aria-label={notion}>
                <h2 className="text-note text-muted">{notion}</h2>
                {methods
                  .filter((candidate) => candidate.notion === notion)
                  .map(({ id, name: label }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={id === method}
                      className={cn(
                        '-ml-3 block w-full border-l-2 py-1 pl-2.5 text-left whitespace-nowrap hover:text-ink',
                        id === method ? 'border-ink font-medium text-ink' : 'border-transparent text-muted',
                      )}
                      onClick={() => show({ method: id })}
                    >
                      {label}
                    </button>
                  ))}
              </section>
            ))}
          </div>
          <div className="mt-6 wide:mt-auto">
            <p className="text-note text-muted">Cliquez deux sommets non reliés pour changer de paire.</p>
            <Button
              className="mt-2"
              onClick={() => show({ pair: isSame(pair, DISTANT_PAIR) ? START_PAIR : DISTANT_PAIR })}
            >
              {isSame(pair, DISTANT_PAIR) ? `Revenir à (${START_PAIR.join(', ')})` : `Essayer (${DISTANT_PAIR.join(', ')})`}
            </Button>
          </div>
        </div>
        <div ref={graphRef} className="min-w-0 overflow-hidden max-wide:h-[420px] wide:flex-1">
          {size && (
            <StepGraph
              size={size}
              pair={pair}
              step={step}
              // La place des marches est gardée à toutes les étapes, pour que le graphe ne bouge pas.
              hasWalkList={steps.some(({ focus }) => focus.walks.length > 0)}
              picking={picking}
              onPick={pick}
            />
          )}
        </div>
      </main>

      <aside className="min-h-0 overflow-y-auto border-line bg-surface p-6 max-wide:border-t wide:border-l">
        <h1 className="text-title font-semibold">{name}</h1>
        <Formula latex={latex} lit={step.terms} className="mt-4 text-[22px]" />
        <p className="mt-4">
          <MathText>{explanation.join(' ')}</MathText>
        </p>
        <div className="mt-4 border-t border-line pt-3">
          <h2 className="font-medium">
            Pour la paire ({pair.join(', ')})
          </h2>
          <ol className="mt-1">
            {steps.map(({ row }, i) => (
              // Les lignes à venir gardent leur place, sans se montrer.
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
      </aside>

      <footer className="flex items-center border-t border-line max-wide:flex-col max-wide:gap-4 max-wide:p-6 wide:col-span-2">
        <div className="min-w-0 flex-1 wide:px-8" aria-live="polite">
          <p className="text-note text-muted">
            {picking === null ? `Étape ${index + 1} sur ${steps.length}` : 'Nouvelle paire'}
          </p>
          <p className="max-w-[900px] text-lead">
            {picking === null ? (
              <MathText>{step.sentence}</MathText>
            ) : (
              (refusal ?? `Choisissez un sommet qui n'est pas relié à ${picking}, ou recliquez ${picking} pour annuler.`)
            )}
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 wide:w-[380px] wide:px-6">
          <Button disabled={index === 0 || picking !== null} onClick={() => move(-1)}>
            Précédent
          </Button>
          <Button variant="solid" disabled={index === steps.length - 1 || picking !== null} onClick={() => move(1)}>
            Suivant
          </Button>
        </div>
      </footer>
    </div>
  );
}

/** Le graphe d'une étape, avec le choix de la marche à montrer quand il y en a. */
function StepGraph({
  size,
  pair,
  step,
  hasWalkList,
  picking,
  onPick,
}: {
  size: { width: number; height: number };
  pair: Pair;
  step: Step;
  hasWalkList: boolean;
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
        size={{ width: size.width, height: size.height - (hasWalkList ? WALKS_HEIGHT : 0) }}
        pair={pair}
        focus={step.focus}
        walk={walks[shown] ?? null}
        picking={picking}
        onPick={onPick}
      />
      {walks.length > 0 && picking === null && (
        <ul className="mx-auto flex max-w-[740px] flex-wrap content-end justify-center gap-1 px-6 pb-5" style={{ height: WALKS_HEIGHT }} aria-label="Marches de cette longueur">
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

/** Place réservée à la liste des marches, sous le graphe : 12 au plus. */
const WALKS_HEIGHT = 150;

/** Les flèches gauche et droite changent d'étape, où que soit le focus. */
function useArrowKeys(onArrow: (direction: 1 | -1) => void) {
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      onArrow(event.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  });
}
