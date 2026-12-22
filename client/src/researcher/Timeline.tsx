import { useLayoutEffect, useMemo, useRef } from 'react';
import type { Profile } from '@/api/types';
import { useSize } from '@/lib/useSize';
import { cn } from '@/lib/utils';
import type { Bar, Scene } from './scene';
import { BREAK_WIDTH, HORIZON, LAST_YEAR, timelineScale, type TimelineScale } from './timelineScale';
import type { Player } from './usePlayer';

const BAR_HEIGHT = 44;
/** Largeur en dessous de laquelle les années ne tiennent plus : sur mobile, la frise défile. */
const MIN_WIDTH = 690;

/** De bas en haut. */
const PARTS: readonly (readonly [keyof Bar, string])[] = [
  ['newcomer', 'bg-muted'],
  ['missed', 'bg-missed'],
  ['confirmed', 'bg-confirmed'],
  ['known', 'bg-ink'],
];

interface TimelineProps {
  profile: Profile;
  player: Player;
  onYear: (year: number) => void;
}

/** La frise : nouveaux collaborateurs par année, année T, puis les deux années inconnues. */
export function Timeline({ profile, player, onYear }: TimelineProps) {
  const { firstYear, year: now } = profile;
  const [sizeRef, size] = useSize();
  const scale = useMemo(
    () => timelineScale(firstYear, Math.max(MIN_WIDTH, size?.width ?? MIN_WIDTH)),
    [firstYear, size?.width],
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const { plan, time } = player;

  useLayoutEffect(() => {
    const paint = () => paintTimeline(rootRef.current!, scale, plan.sceneAt(time.get()).timeline);
    paint();
    return time.on('change', paint);
  }, [plan, time, scale]);

  const { firstChoice, breakLeft } = scale;
  const earlyWidth = scale.widthOf(firstYear);
  // Les années resserrées ne portent que les cinquaines, ou les dizaines si la place manque.
  const step = earlyWidth * 5 >= 40 ? 5 : 10;
  const isLabeled = (year: number) =>
    year >= firstChoice || breakLeft === null || (year % step === 0 && scale.leftOf(year) + 40 < breakLeft);

  return (
    <div ref={sizeRef} className="h-full">
      <div
        ref={rootRef}
        role="group"
        aria-label="Frise des années"
        className="relative h-full"
        style={{ minWidth: MIN_WIDTH }}
      >
        {/* L'axe, coupé là où l'échelle change. */}
        {breakLeft === null ? (
          <Axis left={0} right={0} />
        ) : (
          <>
            <Axis left={0} width={breakLeft} />
            <Axis left={breakLeft + BREAK_WIDTH} right={0} />
            <ScaleBreak left={breakLeft} />
            <span className="absolute top-3 left-0 text-note text-muted">échelle resserrée</span>
          </>
        )}

        <div data-zone className="absolute top-3 bottom-9 left-0 flex items-center justify-center overflow-hidden bg-surface">
          <span className="text-note text-muted">inconnu</span>
        </div>
        <div data-cursor className="absolute top-3 bottom-9 left-0 w-0.5 bg-ink" />

        {scale.years.map((year) => (
          <div
            key={year}
            className="absolute bottom-9 flex -translate-x-1/2 flex-col justify-end"
            style={{
              left: scale.leftOf(year) + scale.widthOf(year) / 2,
              width: Math.min(6, scale.widthOf(year) - 2),
            }}
          >
            {PARTS.map(([part, className]) => (
              <div key={part} data-bar={`${year}-${part}`} className={className} />
            ))}
          </div>
        ))}
        {scale.years.filter(isLabeled).map((year) => (
          <span
            key={year}
            data-year={year}
            className={cn('absolute bottom-2 -translate-x-1/2 text-note text-muted', 'data-current:font-semibold data-current:text-ink')}
            style={{ left: scale.leftOf(year) + scale.widthOf(year) / 2 }}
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
          className="timeline-cursor absolute top-0 h-full"
          style={{
            left: scale.leftOf(firstChoice),
            width: scale.leftOf(LAST_YEAR + 1) - scale.leftOf(firstChoice),
            ['--column' as string]: `${100 / (LAST_YEAR - firstChoice + 1)}%`,
          }}
        />
      </div>
    </div>
  );
}

/**
 * L'échelle des barres suit ce qui est affiché à cet instant. Elle ne s'adapte
 * donc à la suite qu'au moment où la suite arrive.
 */
function paintTimeline(root: HTMLElement, scale: TimelineScale, { cursor, horizon, bars }: Scene['timeline']): void {
  const total = ({ known, confirmed, missed, newcomer }: Bar) => known + confirmed + missed + newcomer;
  const highest = Math.max(1, ...[...bars.values()].map(total));
  for (const element of root.querySelectorAll<HTMLElement>('[data-bar]')) {
    const [year, part] = element.dataset.bar!.split('-');
    const value = bars.get(Number(year))?.[part as keyof Bar] ?? 0;
    const height = value === 0 ? 0 : Math.max(Math.min(1, value) * 3, (value / highest) * BAR_HEIGHT);
    element.style.height = `${height.toFixed(2)}px`;
  }

  // Pendant la révélation, le curseur grignote la zone inconnue.
  const left = scale.leftOf(Math.max(cursor, horizon - HORIZON));
  const zone = root.querySelector<HTMLElement>('[data-zone]')!;
  zone.style.transform = `translateX(${left}px)`;
  zone.style.width = `${Math.max(0, scale.leftOf(horizon) - left)}px`;
  root.querySelector<HTMLElement>('[data-cursor]')!.style.transform = `translateX(${scale.leftOf(cursor) - 1}px)`;

  const current = Math.ceil(cursor) - 1;
  for (const element of root.querySelectorAll<HTMLElement>('[data-year]')) {
    element.toggleAttribute('data-current', Number(element.dataset.year) === current);
  }
}

function Axis({ left, right, width }: { left: number; right?: number; width?: number }) {
  return <div className="absolute bottom-[35px] h-px bg-line" style={{ left, right, width }} />;
}

/** Deux traits obliques : la convention d'un axe interrompu. */
function ScaleBreak({ left }: { left: number }) {
  return (
    <svg
      aria-hidden
      className="absolute bottom-[25px] stroke-muted"
      style={{ left: left + BREAK_WIDTH / 2 - 9 }}
      width="18"
      height="21"
      strokeWidth="1.5"
    >
      <path d="M2 20 8 1M10 20 16 1" />
    </svg>
  );
}
