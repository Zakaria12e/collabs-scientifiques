import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  clearTrials,
  fetchProfile,
  fetchReveal,
  fetchTrials,
  pickResearcher,
  recordTrial,
  type View,
} from '@/api/client';
import { DEFAULT_METHOD, isMethodId, methods } from '@/api/methods';
import type { MethodId, Profile, Reveal, TrialSource, TrialSummary } from '@/api/types';
import { Navigation } from '@/components/Navigation';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { count } from '@/lib/format';
import { useSize } from '@/lib/useSize';
import { Counters } from '@/researcher/Counters';
import { CutList } from '@/researcher/CutList';
import { explainArrival, explainCollaborator, explainPrediction, introduce } from '@/researcher/explain';
import { computeHighlight, type Target } from '@/researcher/highlight';
import { NetworkGraph } from '@/researcher/NetworkGraph';
import { RankingPanel } from '@/researcher/RankingPanel';
import { Search } from '@/researcher/Search';
import { Summary, SUMMARY_CORNER } from '@/researcher/Summary';
import { Timeline } from '@/researcher/Timeline';
import { LAST_YEAR } from '@/researcher/timelineScale';
import { usePlayer } from '@/researcher/usePlayer';

/** À partir de cette largeur, les textes se placent à côté du graphe, et non au-dessus. */
const WIDE_GRAPH = 700;

/** Comment ce chercheur a été choisi. Absent après une recherche ou un clic : rien n'est compté. */
export interface Choice {
  source: TrialSource;
  year: number;
}

const keyOf = ({ id, year, method }: View) => `${id}/${year}/${method}`;

export function ResearcherPage() {
  const params = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const choice = (useLocation().state as { choice?: Choice } | null)?.choice ?? null;

  const requested = search.get('methode');
  const view: View = {
    id: params.id!,
    year: Number(search.get('annee') ?? LAST_YEAR),
    method: isMethodId(requested) ? requested : DEFAULT_METHOD,
  };
  // Un choix ne vaut que pour l'année où il a été fait : ce qui « a eu lieu ensuite » dépend de T.
  const source = choice?.year === view.year ? choice.source : null;
  const goTo = (next: Partial<View> & { source?: TrialSource | null }) => {
    const { id, year, method } = { ...view, ...next };
    const nextChoice = next.source === undefined ? choice : next.source && { source: next.source, year };
    void navigate(`/chercheur/${encodeURIComponent(id)}?annee=${year}&methode=${method}`, {
      state: { choice: nextChoice },
    });
  };
  const select = (id: number) => {
    setTarget(null);
    goTo({ id: String(id), source: null });
  };

  const { data: profile, error, isPlaceholderData } = useQuery({
    queryKey: ['profile', keyOf(view)],
    queryFn: () => fetchProfile(view),
    placeholderData: keepPreviousData,
  });
  const { data: trials } = useQuery({ queryKey: ['trials'], queryFn: fetchTrials });

  // La révélation disparaît d'elle-même dès qu'on change de chercheur, d'année ou de méthode.
  const [shownReveal, setShownReveal] = useState<{ key: string; data: Reveal } | null>(null);
  const reveal = shownReveal?.key === keyOf(view) && !isPlaceholderData ? shownReveal.data : null;
  /** Le nouveau total, gardé de côté : l'afficher tout de suite dévoilerait le bilan. */
  const [pendingTrials, setPendingTrials] = useState<TrialSummary | null>(null);
  const revealing = useMutation({
    mutationFn: async () => {
      setTarget(null);
      const data = await fetchReveal(view);
      setShownReveal({ key: keyOf(view), data });
      // Une même révélation n'est comptée qu'une fois, même si on y revient.
      const isCounted = trials?.trials.some(
        (trial) =>
          String(trial.researcher) === view.id &&
          trial.year === view.year &&
          trial.method === view.method &&
          trial.source === source,
      );
      if (source && !isCounted) setPendingTrials(await recordTrial(view, source));
    },
  });
  const picking = useMutation({
    mutationFn: (mode: TrialSource) => pickResearcher(mode, view),
    onSuccess: ({ id, mode }) => goTo({ id: String(id), source: mode }),
  });
  const resetting = useMutation({
    mutationFn: clearTrials,
    onSuccess: (summary) => queryClient.setQueryData(['trials'], summary),
  });

  const [target, setTarget] = useState<Target | null>(null);
  const [graphRef, size] = useSize();
  const corner = size && size.width >= WIDE_GRAPH ? SUMMARY_CORNER : null;
  const { player, layout } = usePlayer(profile, reveal, size, corner);
  const isRevealing = player?.plan.kind === 'reveal' && player.isPlaying;
  const progress = player?.progress ?? { confirmedUntil: -Infinity, isComplete: false };
  const highlight = useMemo(
    () => (profile && layout && target && !player?.isPlaying ? computeHighlight(profile, layout, target) : null),
    [profile, layout, target, player?.isPlaying],
  );

  // Le compteur attend le bilan, ou l'abandon de la révélation.
  useEffect(() => {
    if (!pendingTrials || isRevealing || (reveal && !progress.isComplete)) return;
    queryClient.setQueryData(['trials'], pendingTrials);
    setPendingTrials(null);
  }, [pendingTrials, isRevealing, reveal, progress.isComplete, queryClient]);

  useSpaceToSkip(player?.isPlaying ? player.finish : null, isRevealing);

  /** Pendant la révélation, un clic n'importe où la termine, sauf sur « Revenir ». */
  const skipOnClick = (event: MouseEvent) => {
    if (!player?.isPlaying) return;
    if (!isRevealing) {
      // L'ouverture s'arrête, et le clic fait quand même ce qu'il devait faire.
      player.finish();
      return;
    }
    if ((event.target as Element).closest('[data-cancel]')) return;
    event.preventDefault();
    event.stopPropagation();
    player.finish();
  };

  // Sur un petit écran, une longue explication peut descendre jusqu'au bilan : il s'efface le temps du survol.
  const explanationRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [explanation, summary] = [explanationRef.current, summaryRef.current];
    if (!explanation || !summary) return;
    const isCovered = explanation.getBoundingClientRect().bottom + 8 > summary.getBoundingClientRect().top;
    summary.style.visibility = highlight && isCovered ? 'hidden' : 'visible';
  });

  const usesNeighborhood = methods.find(({ id }) => id === view.method)!.usesNeighborhood;
  const failure = picking.error ?? error ?? revealing.error ?? resetting.error;
  const isReady = profile !== undefined && !error;

  return (
    <div
      className="min-h-full wide:grid wide:h-full wide:grid-cols-[1fr_380px] wide:grid-rows-[1fr_120px]"
      onClickCapture={skipOnClick}
    >
      <main className="relative min-h-0 min-w-0">
        <div className="pointer-events-none z-10 flex flex-col p-6 wide:absolute wide:inset-0 wide:p-8">
          <Navigation />
          {!error && <h1 className="mt-8 text-title font-semibold">Chercheur {view.id}</h1>}
          {isReady && (
            <div className="text-muted wide:max-w-64 tall:max-w-96">
              {count(profile.collaborators.total, 'collaborateur')} fin {profile.year}
              {profile.collaborators.hidden > 0 &&
                `, dont les ${profile.collaborators.shown.length} plus fréquents à l'écran`}
              .
              {source === 'success' && <p>Choisi parmi les cas réussis.</p>}
              {source === 'random' && (
                <p className="text-note">
                  Tiré au hasard parmi les chercheurs qui ont eu au moins une nouvelle collaboration ensuite.
                </p>
              )}
            </div>
          )}
          {/* Une place fixe : le survol ne déplace rien. */}
          <div ref={explanationRef} className="mt-5 wide:max-w-56 tall:max-w-80" aria-live="polite">
            {failure ? (
              <p>{failure.message}</p>
            ) : highlight && profile ? (
              <Explanation profile={profile} reveal={reveal} target={highlight.target} />
            ) : (
              isReady && !progress.isComplete && <p>{introduce(profile)}</p>
            )}
          </div>
          {reveal && layout && progress.isComplete && (
            <div ref={summaryRef} className="mt-6 wide:absolute wide:bottom-7 wide:left-8 wide:mt-0">
              <Summary reveal={reveal} hiddenCount={layout.hiddenArrivals} usesNeighborhood={usesNeighborhood} />
            </div>
          )}
        </div>

        <div
          ref={graphRef}
          className="overflow-hidden max-wide:h-[100vw] max-wide:max-h-[80vh] wide:absolute wide:inset-0"
        >
          {player && size && !error && (
            <NetworkGraph
              researcherId={profile!.id}
              player={player}
              size={size}
              highlight={highlight}
              onTarget={setTarget}
              onSelect={select}
            />
          )}
        </div>
      </main>

      <aside className="flex min-h-0 flex-col border-line bg-surface max-wide:border-t wide:border-l">
        <div className="space-y-2 p-6 pb-3">
          <Search
            isPicking={picking.isPending}
            onSearch={(id) => goTo({ id, year: LAST_YEAR, source: null })}
            onPick={(mode) => picking.mutate(mode)}
          />
          <Select value={view.method} onValueChange={(method) => goTo({ method: method as MethodId })}>
            <SelectTrigger aria-label="Méthode de prédiction">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {methods.map(({ id, name }) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <CutList>
          {isReady && (
            <RankingPanel
              profile={profile}
              reveal={reveal}
              progress={progress}
              usesNeighborhood={usesNeighborhood}
              target={target}
              onTarget={setTarget}
              onSelect={select}
            />
          )}
        </CutList>
        <div className="px-6 py-3 empty:hidden">
          <Counters trials={trials} onReset={() => resetting.mutate()} />
        </div>
      </aside>

      <footer className="flex items-center gap-6 border-t border-line px-6 max-wide:flex-col max-wide:py-4 wide:col-span-2 wide:gap-0 wide:px-0">
        <div className="h-[119px] min-w-0 flex-1 max-wide:w-full max-wide:overflow-x-auto wide:px-8">
          {isReady && player && <Timeline profile={profile} player={player} onYear={(year) => goTo({ year })} />}
        </div>
        <div className="w-full wide:w-[380px] wide:px-6">
          {isReady &&
            (reveal ? (
              <Button
                data-cancel
                className="w-full"
                // Le second clic d'un double-clic sur « Révéler » ne doit pas tout annuler.
                onClick={(event) => event.detail < 2 && setShownReveal(null)}
              >
                Revenir en {profile.year}
              </Button>
            ) : (
              <Button
                variant="solid"
                className="w-full"
                disabled={revealing.isPending || isPlaceholderData}
                onClick={() => revealing.mutate()}
              >
                Révéler la suite
              </Button>
            ))}
        </div>
      </footer>
    </div>
  );
}

/**
 * Espace termine l'animation. Pendant la révélation, le bouton « Revenir » a
 * encore le focus : sans précaution, Espace l'actionnerait.
 */
function useSpaceToSkip(finish: (() => void) | null, isExclusive: boolean) {
  useEffect(() => {
    if (!finish) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ' ') return;
      const isTyping = (event.target as Element).closest('input, button, [role=combobox]');
      if (!isExclusive && isTyping) return;
      event.preventDefault();
      event.stopPropagation();
      // C'est en relâchant la touche qu'un bouton s'actionne : on l'en empêche aussi.
      const swallow = (release: KeyboardEvent) => release.key === ' ' && release.preventDefault();
      window.addEventListener('keyup', swallow, { capture: true, once: true });
      finish();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [finish, isExclusive]);
}

function Explanation({ profile, reveal, target }: { profile: Profile; reveal: Reveal | null; target: Target }) {
  const sentences = (() => {
    if (target.kind === 'collaborator') {
      const collaborator = profile.collaborators.shown.find(({ id }) => id === target.id);
      return collaborator ? explainCollaborator(collaborator) : [];
    }
    if (target.kind === 'arrival') {
      const arrival = reveal?.collaborations.find(({ id }) => id === target.id);
      return arrival ? explainArrival(profile, arrival) : [];
    }
    const prediction = profile.predictions.find(({ id }) => id === target.id);
    return prediction ? explainPrediction(profile, prediction) : [];
  })();
  return (
    <>
      <p className="font-semibold">{target.id}</p>
      {sentences.map((sentence) => (
        <p key={sentence}>{sentence}</p>
      ))}
    </>
  );
}
