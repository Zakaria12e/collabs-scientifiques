import type { Reveal } from '@/api/types';
import { count } from '@/lib/format';
import { cn } from '@/lib/utils';

interface SummaryProps {
  reveal: Reveal;
  /** Nouvelles collaborations absentes du graphe, faute de place. */
  hiddenCount: number;
  /** Pendant un survol, la légende laisse la place à l'explication. */
  isQuiet: boolean;
}

/** Place occupée par la ligne « sur 10 », marges comprises : le graphe la contourne. */
export const SUMMARY_CORNER = { width: 366, height: 142 };

/** Le bilan de la révélation : le seul très grand texte de l'application. */
export function Summary({ reveal, hiddenCount, isQuiet }: SummaryProps) {
  const [first, last] = reveal.revealedYears;
  const countOf = (...statuses: string[]) =>
    reveal.collaborations.filter(({ status }) => statuses.includes(status)).length;
  const missed = countOf('missed', 'unscored');
  const newcomers = countOf('newcomer');

  return (
    <div role="status">
      <div className={cn('wide:max-w-52 tall:max-w-80', isQuiet && 'invisible')}>
        {reveal.collaborations.length === 0 ? (
          <p>
            Aucune nouvelle collaboration en {first} ni en {last} : il n'y avait rien à prédire.
          </p>
        ) : (
          <>
            <p>
              Prédictions confirmées en {first} ou {last}
            </p>
            {missed > 0 && (
              <p className="text-muted">
                {count(missed, 'collaboration')} non prédite{missed > 1 && 's'}
              </p>
            )}
            {newcomers > 0 && (
              <p className="text-muted">
                {newcomers > 1
                  ? `${newcomers} nouveaux auteurs, impossibles à prédire`
                  : '1 nouvel auteur, impossible à prédire'}
              </p>
            )}
            {hiddenCount > 0 && (
              <p className="text-muted">
                {hiddenCount} {hiddenCount > 1 ? 'visibles' : 'visible'} seulement dans la liste
              </p>
            )}
          </>
        )}
      </div>
      {/* Deux lignes : le bilan tient dans l'angle libre, sans toucher au deuxième cercle. */}
      <p className="mt-5 -ml-1.5 text-[124px] leading-[0.82] font-medium tracking-[-0.05em]">
        {reveal.correct}
        <br />
        sur {reveal.predictionCount}
      </p>
    </div>
  );
}
