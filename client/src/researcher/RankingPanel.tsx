import type { ReactNode } from 'react';
import type { PredictionDetails, Profile, Reveal, RevealedCollaboration } from '@/api/types';
import { formatRank, formatScore } from '@/lib/format';
import { cn } from '@/lib/utils';
import { missedMention } from './explain';
import type { Target } from './highlight';

interface RankingPanelProps {
  profile: Profile;
  reveal: Reveal | null;
  usesNeighborhood: boolean;
  target: Target | null;
  onTarget: (target: Target | null) => void;
  onSelect: (id: number) => void;
}

/** Le classement des 10 prédictions, puis, après la révélation, ce qui leur a échappé. */
export function RankingPanel({ profile, reveal, usesNeighborhood, target, onTarget, onSelect }: RankingPanelProps) {
  const revealed = new Map(reveal?.collaborations.map((c) => [c.id, c]));
  const others = reveal?.collaborations.filter(({ status }) => status !== 'predicted') ?? [];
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

  return (
    <div onMouseLeave={() => onTarget(null)}>
      {profile.predictions.length === 0 && (
        <p className="text-muted">Cette méthode ne trouve aucun candidat. Essayez Katz ou PageRank.</p>
      )}
      <ol>
        {profile.predictions.map((prediction, i) => {
          const collaboration = revealed.get(prediction.id);
          const isFirstOfRank = i === 0 || profile.predictions[i - 1].rank !== prediction.rank;
          return (
            <li key={prediction.id}>
              <Row {...rowProps(collaboration ? 'arrival' : 'prediction', prediction.id)}>
                <span className="w-28 shrink-0">
                  {isFirstOfRank ? <Rank prediction={prediction} /> : <span className="sr-only">{rankText(prediction)}</span>}
                </span>
                <PredictionOutcome prediction={prediction} collaboration={collaboration} isRevealed={reveal !== null} />
              </Row>
            </li>
          );
        })}
      </ol>

      {byImportance.length > 0 && (
        <>
          <h2 className="mt-4 mb-1 font-medium">Non prédites</h2>
          <ul>
            {byImportance.map((collaboration) => (
              <li key={collaboration.id}>
                <Row {...rowProps('arrival', collaboration.id)}>
                  <Mark className={collaboration.status === 'newcomer' ? 'border-muted' : 'border-missed'} />
                  <span className="w-16">{collaboration.id}</span>
                  <span className={cn('ml-auto text-note whitespace-nowrap', collaboration.status === 'newcomer' ? 'text-muted' : 'text-missed')}>
                    {missedMention(collaboration, profile.predictions.length, usesNeighborhood)}
                  </span>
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

function PredictionOutcome({
  prediction,
  collaboration,
  isRevealed,
}: {
  prediction: PredictionDetails;
  collaboration: RevealedCollaboration | undefined;
  isRevealed: boolean;
}) {
  if (collaboration) {
    return (
      <>
        <span className="font-medium text-confirmed">{prediction.id}</span>
        <span className="ml-auto flex items-center gap-2 text-confirmed">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M1.5 6.5 4.5 9.5 10.5 2.5" />
          </svg>
          <span className="sr-only">confirmée en </span>
          {collaboration.year}
        </span>
      </>
    );
  }
  return (
    <>
      <span className={cn(isRevealed && 'text-muted')}>{prediction.id}</span>
      <span className="ml-auto text-muted">{formatScore(prediction.score)}</span>
      {isRevealed && <span className="sr-only">non confirmée</span>}
    </>
  );
}

function Mark({ className }: { className: string }) {
  return <span aria-hidden className={cn('mr-3 size-3 shrink-0 rounded-full border-2', className)} />;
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
      className={cn('-mx-2 flex h-7 tall:h-8 w-[calc(100%+16px)] items-center rounded-sm px-2 text-left', isActive && 'bg-line')}
      onMouseEnter={() => onTarget(true)}
      onFocus={() => onTarget(true)}
      onBlur={() => onTarget(false)}
      onClick={onSelect}
    >
      {children}
    </button>
  );
}
