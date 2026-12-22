import type { Profile, Reveal, RevealStatus } from '@/api/types';
import { count } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Les années que l'API accepte. Les données vont jusqu'à deux ans après la dernière. */
export const FIRST_YEAR = 2005;
export const LAST_YEAR = 2017;
const HORIZON = 2;

const BAR_HEIGHT = 44;

interface TimelineProps {
  profile: Profile;
  reveal: Reveal | null;
  onYear: (year: number) => void;
}

/**
 * La frise : nouveaux collaborateurs par année, année T, puis les deux années
 * inconnues.
 *
 * Elle commence à la première publication. Les années qu'on peut choisir gardent
 * une largeur minimale ; les plus anciennes se resserrent s'il le faut.
 */
export function Timeline({ profile, reveal, onYear }: TimelineProps) {
  const { year: now, firstYear } = profile;
  const years = Array.from({ length: LAST_YEAR + HORIZON - firstYear + 1 }, (_, i) => firstYear + i);
  const known = new Map(profile.history.map(({ year, newCollaborators }) => [year, newCollaborators]));
  const future = (year: number, ...statuses: RevealStatus[]) =>
    reveal?.collaborations.filter((c) => c.year === year && statuses.includes(c.status)).length ?? 0;
  const totalOf = (year: number) =>
    known.get(year) ?? future(year, 'predicted', 'missed', 'unscored', 'newcomer');
  const highest = Math.max(1, ...years.map(totalOf));
  const heightOf = (value: number) => (value === 0 ? 0 : Math.max(3, (value / highest) * BAR_HEIGHT));

  const firstChoice = Math.max(FIRST_YEAR, firstYear);
  const early = firstChoice - firstYear;
  const column = (year: number) => year - firstYear + 1;
  // Les années anciennes sont étroites : on n'y écrit que les dizaines et les cinquaines.
  const isLabeled = (year: number) => year >= firstChoice || early <= 6 || (year % 5 === 0 && year < firstChoice - 1);

  return (
    <div
      role="group"
      aria-label="Frise des années"
      className="grid h-full grid-rows-[1fr_36px] pt-3"
      style={{
        gridTemplateColumns: `${early > 0 ? `repeat(${early}, minmax(0, 1fr)) ` : ''}repeat(${years.length - early}, minmax(44px, 1fr))`,
      }}
    >
      {/* Vide tant que la suite n'est pas révélée. Son bord gauche marque la fin de l'année T. */}
      <div
        className="flex items-center justify-center border-l-2 border-ink bg-surface"
        style={{ gridRow: 1, gridColumn: `${column(now + 1)} / span ${HORIZON}` }}
      >
        {!reveal && <span className="text-note text-muted">inconnu</span>}
      </div>

      {years.map((year) => {
        const isKnown = known.has(year) || (reveal !== null && year > now && year <= now + HORIZON);
        return (
          <div
            key={year}
            role="img"
            aria-label={isKnown ? `${year} : ${count(totalOf(year), 'collaborateur')} de plus` : `${year} : inconnu`}
            className="flex w-1.5 flex-col justify-end justify-self-center"
            style={{ gridRow: 1, gridColumn: column(year) }}
          >
            <Bar height={heightOf(future(year, 'newcomer'))} className="bg-muted" />
            <Bar height={heightOf(future(year, 'missed', 'unscored'))} className="bg-missed" />
            <Bar height={heightOf(future(year, 'predicted'))} className="bg-confirmed" />
            <Bar height={heightOf(known.get(year) ?? 0)} className="bg-ink" />
          </div>
        );
      })}
      {years.filter(isLabeled).map((year) => (
        <span
          key={year}
          className={cn('mt-1.5 justify-self-center text-note', year === now ? 'font-semibold text-ink' : 'text-muted')}
          style={{ gridRow: 2, gridColumn: column(year) }}
        >
          {year}
        </span>
      ))}

      <input
        type="range"
        aria-label="Année à laquelle on se place"
        min={firstChoice}
        max={LAST_YEAR}
        value={now}
        disabled={firstChoice === LAST_YEAR}
        onChange={(event) => onYear(Number(event.target.value))}
        className="timeline-cursor h-full w-full"
        style={{
          gridRow: '1 / span 2',
          gridColumn: `${column(firstChoice)} / ${column(LAST_YEAR) + 1}`,
          ['--column' as string]: `${100 / (LAST_YEAR - firstChoice + 1)}%`,
        }}
      />
    </div>
  );
}

function Bar({ height, className }: { height: number; className: string }) {
  return height > 0 ? <div className={cn('mt-px shrink-0', className)} style={{ height }} /> : null;
}
