import type { ReactNode } from 'react';
import type { PredictionDetails, Profile, Reveal, RevealedCollaboration } from '@/api/types';
import { formatInteger, formatRank, formatScore } from '@/lib/format';
import { cn } from '@/lib/utils';
import { missedMention } from './explain';
import type { Target } from './highlight';
import type { RevealProgress } from './plans';

interface RankingPanelProps {
  profile: Profile;
  reveal: Reveal | null;
  /** La liste ne devance jamais le graphe : elle suit la même horloge. */
  progress: RevealProgress;
  usesNeighborhood: boolean;
  target: Target | null;
  onTarget: (target: Target | null) => void;
  onSelect: (id: number) => void;
}

/** Le classement des 10 prédictions, puis, après la révélation, ce qui leur a échappé. */
export function RankingPanel(props: RankingPanelProps) {
  const { profile, reveal, progress, usesNeighborhood, target, onTarget, onSelect } = props;
  const confirmed = new Map(
    reveal?.collaborations
      .filter(({ status, year }) => status === 'predicted' && year <= progress.confirmedUntil)
      .map((collaboration) => [collaboration.id, collaboration]),
  );
  const others = progress.isComplete
    ? (reveal?.collaborations.filter(({ status }) => status !== 'predicted') ?? [])
    : [];
  const byImportance = [
    ...others.filter(({ status }) => status === 'missed').sort((a, b) => a.rank! - b.rank!),
    ...others.filter(({ status }) => status === 'unscored'),
    ...others.filter(({ status }) => status === 'newcomer'),
  ];
  const rowProps = (kind: Target['kind'], id: number) => ({
    isActive: target?.id === id,
    onTarget: (on: boolean) => onTarget(on ? { kind, id } : null),
    onSelect: () => onSelect(id),
  });

  if (profile.predictions.length === 0) {
    return <p className="text-muted">Cette méthode ne trouve aucun candidat. Essayez Katz ou PageRank.</p>;
  }
  return (
    <div onMouseLeave={() => onTarget(null)}>
      <p className="text-right text-note text-muted">Score</p>
      <ol>
        {profile.predictions.map((prediction, i) => {
          const collaboration = confirmed.get(prediction.id);
          const isFirstOfRank = i === 0 || profile.predictions[i - 1].rank !== prediction.rank;
          return (
            <li key={prediction.id}>
              <Row {...rowProps(collaboration && progress.isComplete ? 'arrival' : 'prediction', prediction.id)}>
                <span className="w-28 shrink-0">
                  {isFirstOfRank ? <Rank prediction={prediction} /> : <span className="sr-only">{rankText(prediction)}</span>}
                </span>
                <span
                  className={cn(collaboration ? 'font-medium text-confirmed' : progress.isComplete && 'text-muted')}
                >
                  {prediction.id}
                </span>
                {collaboration && <Confirmation year={collaboration.year} />}
                <span className="ml-auto text-muted">{formatScore(prediction.score)}</span>
                {progress.isComplete && !collaboration && <span className="sr-only">non confirmée</span>}
              </Row>
            </li>
          );
        })}
      </ol>

      {byImportance.length > 0 && (
        <>
          <h2 className="mt-4 mb-1 font-medium">Non prédites ({formatInteger(byImportance.length)})</h2>
          <ul>
            {byImportance.map((collaboration) => (
              <li key={collaboration.id}>
                <Row {...rowProps('arrival', collaboration.id)}>
                  <Missed
                    collaboration={collaboration}
                    mention={missedMention(collaboration, profile.predictions.length, usesNeighborhood)}
                  />
                </Row>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const rankText = ({ rank, tiedCount }: PredictionDetails) => `${formatRank(rank)}${tiedCount > 1 ? ' à égalité' : ''}`;

function Rank({ prediction }: { prediction: PredictionDetails }) {
  return (
    <>
      {formatRank(prediction.rank)}
      {prediction.tiedCount > 1 && <span className="text-note text-muted"> à égalité</span>}
    </>
  );
}

function Confirmation({ year }: { year: number }) {
  return (
    <span className="ml-3 flex items-center gap-1.5 text-note text-confirmed">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M1.5 6.5 4.5 9.5 10.5 2.5" />
      </svg>
      <span className="sr-only">confirmée en </span>
      {year}
    </span>
  );
}

/** Une mention courte tient à droite du numéro ; une phrase passe dessous. */
function Missed({ collaboration, mention }: { collaboration: RevealedCollaboration; mention: string }) {
  const isNewcomer = collaboration.status === 'newcomer';
  const isSentence = mention.length > 36;
  return (
    <>
      <span
        aria-hidden
        className={cn('mr-3 size-3 shrink-0 self-start rounded-full border-2', isNewcomer ? 'border-muted' : 'border-missed', 'mt-1.5')}
      />
      <span className={cn('flex min-w-0 flex-1 items-baseline', isSentence && 'flex-col')}>
        {collaboration.id}
        <span
          className={cn('text-note', isNewcomer ? 'text-muted' : 'text-missed', !isSentence && 'ml-auto whitespace-nowrap')}
        >
          {mention}
        </span>
      </span>
    </>
  );
}

function Row({
  isActive,
  onTarget,
  onSelect,
  children,
}: {
  isActive: boolean;
  onTarget: (on: boolean) => void;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-row
      className={cn(
        '-mx-2 flex min-h-7 w-[calc(100%+16px)] items-center rounded-sm px-2 py-0.5 text-left tall:min-h-8',
        isActive && 'bg-line',
      )}
      onMouseEnter={() => onTarget(true)}
      onFocus={() => onTarget(true)}
      onBlur={() => onTarget(false)}
      onClick={onSelect}
    >
      {children}
    </button>
  );
}
