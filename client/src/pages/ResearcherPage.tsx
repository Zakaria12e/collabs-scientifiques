import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { fetchProfile, fetchReveal, fetchTrials, pickResearcher, recordTrial, type View } from '@/api/client';
import { DEFAULT_METHOD, isMethodId, methods } from '@/api/methods';
import type { MethodId, Reveal, TrialSource } from '@/api/types';
import { Navigation } from '@/components/Navigation';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { count, formatInteger } from '@/lib/format';
import { useSize } from '@/lib/useSize';
import { cn } from '@/lib/utils';
import { Counters } from '@/researcher/Counters';
import { explainArrival, explainCollaborator, explainPrediction } from '@/researcher/explain';
import { computeHighlight, type Target } from '@/researcher/highlight';
import { computeLayout } from '@/researcher/layout';
import { NetworkGraph } from '@/researcher/NetworkGraph';
import { RankingPanel } from '@/researcher/RankingPanel';
import { Search } from '@/researcher/Search';
import { Summary, SUMMARY_CORNER } from '@/researcher/Summary';
import { LAST_YEAR, Timeline } from '@/researcher/Timeline';

/** À partir de cette largeur, les textes se placent à côté du graphe, et non au-dessus. */
const WIDE_GRAPH = 700;

/** Une même révélation n'est comptée qu'une fois, même si on y revient. */
const counted = new Set<string>();

const keyOf = ({ id, year, method }: View) => `${id}/${year}/${method}`;

export function ResearcherPage() {
  const params = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Comment ce chercheur a été choisi. Absent après une recherche ou un clic : rien n'est compté.
  const source = (useLocation().state as { source?: TrialSource } | null)?.source ?? null;

  const requested = search.get('methode');
  const view: View = {
    id: params.id!,
    year: Number(search.get('annee') ?? LAST_YEAR),
    method: isMethodId(requested) ? requested : DEFAULT_METHOD,
  };
  const goTo = (next: Partial<View> & { source?: TrialSource | null }) => {
    const { id, year, method } = { ...view, ...next };
    void navigate(`/chercheur/${encodeURIComponent(id)}?annee=${year}&methode=${method}`, {
      state: { source: next.source === undefined ? source : next.source },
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
  const revealing = useMutation({
    mutationFn: async () => {
      const data = await fetchReveal(view);
      setShownReveal({ key: keyOf(view), data });
      const trialKey = `${source}/${keyOf(view)}`;
      if (source && !counted.has(trialKey)) {
        counted.add(trialKey);
        queryClient.setQueryData(['trials'], await recordTrial(view, source));
      }
    },
  });
  const picking = useMutation({
    mutationFn: (mode: TrialSource) => pickResearcher(mode, view),
    onSuccess: ({ id, mode }) => goTo({ id: String(id), source: mode }),
  });

  const [target, setTarget] = useState<Target | null>(null);
  const [graphRef, size] = useSize();
  const layout = useMemo(
    () => profile && size && computeLayout(profile, reveal, size, size.width >= WIDE_GRAPH ? SUMMARY_CORNER : null),
    [profile, reveal, size],
  );
  const highlight = profile && layout && target ? computeHighlight(profile, layout, target) : null;
  const usesNeighborhood = methods.find(({ id }) => id === view.method)!.usesNeighborhood;
  const failure = picking.error ?? error ?? revealing.error;

  return (
    <div className="min-h-full wide:grid wide:h-full wide:grid-cols-[1fr_380px] wide:grid-rows-[1fr_120px]">
      <main className="relative min-h-0 min-w-0">
        <div className="pointer-events-none z-10 flex flex-col p-6 wide:absolute wide:inset-0 wide:p-8">
          <Navigation />
          {!error && <h1 className="mt-8 text-title font-semibold">Chercheur {view.id}</h1>}
          {profile && !error && (
            <p className="text-muted wide:max-w-64 tall:max-w-96">
              {count(profile.collaborators.total, 'collaborateur')} fin {profile.year}
              {profile.collaborators.hidden > 0 &&
                `, dont les ${profile.collaborators.shown.length} plus fréquents à l'écran`}
              .{source === 'success' && ' Cas réussi, choisi exprès.'}
            </p>
          )}
          {/* Une place fixe : le survol ne déplace rien. */}
          <div className={cn('mt-6 wide:max-w-56 tall:max-w-80', failure ? 'mt-8' : 'max-wide:hidden')} aria-live="polite">
            {failure && <p>{failure.message}</p>}
            {!failure && highlight && profile && (
              <Explanation profile={profile} reveal={reveal} target={highlight.target} />
            )}
          </div>
          {reveal && layout && (
            <div className="mt-6 wide:absolute wide:bottom-8 wide:left-8 wide:mt-0">
              <Summary reveal={reveal} hiddenCount={layout.hiddenArrivals} isQuiet={highlight !== null} />
            </div>
          )}
        </div>

        <div ref={graphRef} className="overflow-hidden max-wide:h-[100vw] max-wide:max-h-[80vh] wide:absolute wide:inset-0">
          {profile && layout && size && !error && (
            <NetworkGraph
              profile={profile}
              layout={layout}
              size={size}
              isRevealed={reveal !== null}
              highlight={highlight}
              onTarget={setTarget}
              onSelect={select}
            />
          )}
        </div>
      </main>

      <aside className="flex min-h-0 flex-col border-line bg-surface max-wide:border-t wide:border-l">
        <div className="space-y-2 p-6 pb-4">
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
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
          {profile && !error && (
            <RankingPanel
              profile={profile}
              reveal={reveal}
              usesNeighborhood={usesNeighborhood}
              target={target}
              onTarget={setTarget}
              onSelect={select}
            />
          )}
        </div>
        <div className="border-t border-line px-6 py-3 empty:hidden">
          <Counters trials={trials} />
        </div>
      </aside>

      <footer className="flex items-center gap-6 border-t border-line px-6 max-wide:flex-col max-wide:py-4 wide:col-span-2 wide:gap-0 wide:px-0">
        <div className="h-[119px] min-w-0 flex-1 max-wide:w-full max-wide:overflow-x-auto wide:px-8">
          {profile && !error && (
            <Timeline profile={profile} reveal={reveal} onYear={(year) => goTo({ year })} />
          )}
        </div>
        <div className="w-full wide:w-[380px] wide:px-6">
          {profile &&
            !error &&
            (reveal ? (
              <Button className="w-full" onClick={() => setShownReveal(null)}>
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
      <span className="sr-only">{profile && `${formatInteger(profile.candidateCount)} candidats`}</span>
    </div>
  );
}

function Explanation({
  profile,
  reveal,
  target,
}: {
  profile: NonNullable<Parameters<typeof explainPrediction>[0]>;
  reveal: Reveal | null;
  target: Target;
}) {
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
