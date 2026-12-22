import type { Reveal } from '@/api/types';
import { count, formatInteger } from '@/lib/format';
import { cn } from '@/lib/utils';

interface SummaryProps {
  reveal: Reveal;
  /** Nouvelles collaborations absentes du graphe, faute de place. */
  hiddenCount: number;
}

/**
 * Place occupée par le bilan le plus long, marges comprises. Le graphe la
 * laisse libre dès le départ, pour que rien ne bouge quand le bilan arrive.
 */
export const SUMMARY_CORNER = { width: 262, height: 312 };

/** Le bilan de la révélation : le seul très grand texte de l'application. */
export function Summary({ reveal, hiddenCount }: SummaryProps) {
  const [first, last] = reveal.revealedYears;
  const countOf = (...statuses: string[]) =>
    reveal.collaborations.filter(({ status }) => statuses.includes(status)).length;
  const missed = countOf('missed', 'unscored');
  const newcomers = countOf('newcomer');

  return (
    <div role="status" className="wide:max-w-[230px] tall:max-w-96">
      <p className="flex items-baseline gap-3 font-medium">
        <span
          className={cn(
            '-ml-1.5 leading-[0.76] tracking-[-0.05em]',
            reveal.correct > 9 ? 'text-[132px]' : 'text-[168px]',
          )}
        >
          {reveal.correct}
        </span>
        <span className="text-[32px] leading-none whitespace-nowrap">sur {reveal.predictionCount}</span>
      </p>
      {reveal.collaborations.length === 0 ? (
        <p className="mt-5">
          Aucune nouvelle collaboration en {first} ni en {last} : il n'y avait rien à prédire.
        </p>
      ) : (
        <>
          <p className="mt-5">
            {reveal.correct > 1 ? 'prédictions confirmées' : 'prédiction confirmée'} en {first} ou {last}
          </p>
          <div className="text-muted">
            {missed > 0 && (
              <p>
                {count(missed, 'collaboration')} non prédite{missed > 1 && 's'}
              </p>
            )}
            {newcomers > 0 && <p>{newcomers > 1 ? `${newcomers} nouveaux auteurs` : '1 nouvel auteur'}</p>}
            {hiddenCount > 0 && <p>{formatInteger(hiddenCount)} dans la liste seulement</p>}
          </div>
        </>
      )}
    </div>
  );
}
