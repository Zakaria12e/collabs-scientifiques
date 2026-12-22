import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { fetchEvaluation } from '@/api/client';
import type { EvaluatedId, EvaluationResponse } from '@/api/types';
import { Navigation } from '@/components/Navigation';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useSize } from '@/lib/useSize';
import { hiddenTies, type Measure } from '@/results/arrange';
import { describeDiscoveries } from '@/results/discoveries';
import { DiscoveryList } from '@/results/DiscoveryList';
import { DotChart } from '@/results/DotChart';
import { ResultsTable } from '@/results/ResultsTable';

const definitions: Record<Measure, string> = {
  success:
    'Part des chercheurs pour qui au moins une des 10 prédictions est juste, parmi les chercheurs qui ont eu de nouvelles collaborations.',
  auc: "Chance qu'une nouvelle collaboration soit mieux classée qu'une paire d'auteurs prise au hasard.",
};

export function ResultsPage() {
  const { data: evaluation, error } = useQuery({ queryKey: ['evaluation'], queryFn: fetchEvaluation });
  if (!evaluation) {
    return (
      <main className="p-6 wide:p-8">
        <Navigation />
        {error && <p className="mt-8">{error.message}</p>}
      </main>
    );
  }
  return <Results evaluation={evaluation} />;
}

function Results({ evaluation }: { evaluation: EvaluationResponse }) {
  const [measure, setMeasure] = useState<Measure>('success');
  const [selected, setSelected] = useState<string | null>(null);
  const [chartRef, size] = useSize();
  const discoveries = useMemo(() => describeDiscoveries(evaluation), [evaluation]);
  const highlighted = discoveries.find(({ key }) => key === selected)?.ids ?? null;
  const nameOf = (id: EvaluatedId) => evaluation.methods.find((method) => method.id === id)!.name;
  const ties = hiddenTies(evaluation.average, measure);

  return (
    <>
      {/* Un peu moins haut que l'écran : le titre suivant dépasse et invite à défiler. */}
      <div className="border-b border-line wide:grid wide:h-[calc(100vh-64px)] wide:min-h-[640px] wide:grid-cols-[1fr_380px]">
        <main className="flex min-w-0 flex-col p-6 wide:p-8 wide:pb-3">
          <Navigation />
          <h1 className="sr-only">Résultats</h1>
          <div className="mt-6 flex items-center gap-6 max-wide:flex-col max-wide:items-start">
            <ToggleGroup
              type="single"
              aria-label="Mesure affichée"
              value={measure}
              onValueChange={(value) => value && setMeasure(value as Measure)}
            >
              <ToggleGroupItem value="success">Succès@10</ToggleGroupItem>
              <ToggleGroupItem value="auc">AUC</ToggleGroupItem>
            </ToggleGroup>
            <p className="max-w-[600px]" aria-live="polite">
              {definitions[measure]}
            </p>
          </div>
          <p className="mt-4 text-note text-muted">
            Gros point : moyenne des {evaluation.epochs.length} époques, avec sa marge d'erreur à 95 %. Petits points :
            une époque chacun.
            {ties.length > 0 &&
              ` Non départagées non plus : ${ties.map(([a, b]) => `${nameOf(a)} et ${nameOf(b)}`).join(' ; ')}.`}
          </p>
          <div className="mt-3 overflow-x-auto max-wide:h-[520px] wide:min-h-0 wide:flex-1">
            <div ref={chartRef} className="h-full min-w-[760px]">
              {size && <DotChart evaluation={evaluation} measure={measure} size={size} highlighted={highlighted} />}
            </div>
          </div>
        </main>
        <aside className="border-line bg-surface max-wide:border-t wide:border-l" aria-label="Quatre découvertes">
          <DiscoveryList discoveries={discoveries} selected={selected} onSelect={setSelected} />
        </aside>
      </div>

      <section className="p-6 wide:p-8 wide:pt-5">
        <h2 className="text-title font-semibold">Tous les résultats</h2>
        <p className="mt-1 mb-2 text-muted">Chaque valeur est donnée avec sa marge d'erreur à 95 %.</p>
        <ResultsTable evaluation={evaluation} />
      </section>

      <section className="border-t border-line p-6 wide:p-8">
        <h2 className="text-title font-semibold">Ce que ces résultats ne disent pas</h2>
        <ul className="mt-4 max-w-[760px] space-y-3">
          {limits(evaluation).map((sentence) => (
            <li key={sentence}>{sentence}</li>
          ))}
        </ul>
      </section>
    </>
  );
}

function limits({ epochs }: EvaluationResponse): string[] {
  return [
    "Le succès@10 ne se mesure que parmi les chercheurs qui ont eu de nouvelles collaborations. Pour les autres, il n'y a rien à prédire : ce n'est pas la chance de réussite pour n'importe qui.",
    "Une prédiction non confirmée n'est pas forcément fausse. Nous regardons deux ans : la collaboration a pu commencer plus tard.",
    "Un score sert à classer. Ce n'est pas une probabilité.",
    "Un auteur qui n'a encore rien publié est impossible à prédire : il n'est pas dans le graphe.",
    `Les marges d'erreur viennent du tirage de ${epochs[0].authorCount} chercheurs par époque. Elles ne garantissent rien pour les années suivantes.`,
    "« À égalité » veut dire que l'écart est plus petit que la marge d'erreur. Cela ne prouve pas que deux méthodes se valent.",
  ];
}
