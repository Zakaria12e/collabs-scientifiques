import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { EvaluatedId, EvaluationResponse } from '@/api/types';
import { formatEstimate, formatMeasure } from '@/lib/format';
import { domainOf, placeRows, tieGroups, type Measure } from './arrange';

interface DotChartProps {
  evaluation: EvaluationResponse;
  measure: Measure;
  size: { width: number; height: number };
  /** Les lignes à mettre en évidence, ou `null` pour toutes. */
  highlighted: readonly EvaluatedId[] | null;
  /** Opacité des autres lignes. Un vidéoprojecteur en demande davantage qu'un écran. */
  dimmed?: number;
}

const TOP = 34;
const BOTTOM = 30;
/** Colonnes : la mention « à égalité », le nom de la méthode, puis la valeur à droite. */
const COLUMNS = { tie: 78, name: 212, value: 124 };

/** Le glissement est lent exprès : on doit pouvoir suivre une ligne des yeux. */
const GLIDE = { duration: 0.9, ease: [0.65, 0, 0.35, 1] as const };

interface Hover {
  id: EvaluatedId;
  epoch: number;
}

/**
 * Une ligne par méthode : la moyenne et sa marge d'erreur, puis les 5 époques
 * juste en dessous. Seulement du blanc et des gris : ici, les couleurs de
 * l'écran Chercheur n'auraient aucun sens.
 */
export function DotChart({ evaluation, measure, size, highlighted, dimmed = 0.22 }: DotChartProps) {
  const { epochs, average, methods } = evaluation;
  const glide = useReducedMotion() ? { duration: 0 } : GLIDE;
  const [hover, setHover] = useState<Hover | null>(null);

  const domain = useMemo(() => domainOf(evaluation, measure), [evaluation, measure]);
  const { rows, brackets, rowHeight } = useMemo(
    () => placeRows(tieGroups(average, measure), size.height - TOP - BOTTOM),
    [average, measure, size.height],
  );
  const left = COLUMNS.tie + COLUMNS.name;
  const right = size.width - COLUMNS.value;
  const x = (value: number) => left + ((value - domain.min) / (domain.max - domain.min)) * (right - left);

  const reference = average.methods.find(({ id }) => id === 'random')!.success;
  const mark = measure === 'success' ? reference : { value: 0.5, margin: 0 };
  /** Un point assez gros pour se voir de loin, assez petit pour ne pas cacher sa marge. */
  const meanRadius = rowHeight > 70 ? 8 : 6;
  const nameOf = (id: EvaluatedId) => methods.find((method) => method.id === id)!.name;

  return (
    <svg
      width={size.width}
      height={size.height}
      className="block overflow-visible text-[14px]"
      role="group"
      aria-label={measure === 'success' ? 'Succès@10 des 7 méthodes' : 'AUC des 7 méthodes'}
      onPointerLeave={() => setHover(null)}
    >
      <AnimatePresence initial={false}>
        <motion.g key={measure} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: glide.duration / 2 }}>
          {domain.ticks.map((tick) => (
            <g key={tick}>
              <line x1={x(tick)} x2={x(tick)} y1={TOP} y2={size.height - BOTTOM} className="stroke-line" />
              <text x={x(tick)} y={size.height - 8} textAnchor="middle" className="fill-muted">
                {tick.toLocaleString('fr-FR', { minimumFractionDigits: measure === 'success' ? 2 : 1 })}
              </text>
            </g>
          ))}
        </motion.g>
      </AnimatePresence>

      {/* Le repère : sa propre marge d'erreur, puis sa valeur. */}
      <motion.rect
        initial={false}
        animate={{ x: x(mark.value - mark.margin), width: x(mark.value + mark.margin) - x(mark.value - mark.margin) }}
        transition={glide}
        y={TOP}
        height={size.height - TOP - BOTTOM}
        className="fill-line"
        opacity={0.6}
      />
      <motion.line
        initial={false}
        animate={{ x1: x(mark.value), x2: x(mark.value) }}
        transition={glide}
        y1={TOP - 8}
        y2={size.height - BOTTOM}
        className="stroke-muted"
        strokeWidth={1.5}
      />
      <AnimatePresence initial={false}>
        <motion.text
          key={measure}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.3, delay: glide.duration * 0.7 } }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          x={x(mark.value)}
          y={TOP - 16}
          className="fill-muted"
        >
        {measure === 'success'
          ? `Hasard parmi les voisins des voisins : ${formatEstimate(reference)}`
          : `${(0.5).toLocaleString('fr-FR')} : autant jouer à pile ou face`}
        </motion.text>
      </AnimatePresence>

      {/* Les méthodes qu'on ne peut pas départager sont réunies par une accolade droite. */}
      <AnimatePresence initial={false}>
        {brackets.map(({ ids, top, bottom }) => (
          <motion.g
            key={`${measure}-${ids.join('-')}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.3, delay: glide.duration * 0.8 } }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
          >
            <path
              d={`M${COLUMNS.tie - 8} ${TOP + top + 8} h-6 V${TOP + bottom - 8} h6`}
              fill="none"
              className="stroke-muted"
              strokeWidth={1.5}
            />
            <text x={0} y={TOP + (top + bottom) / 2} dominantBaseline="central" className="fill-muted">
              à égalité
            </text>
          </motion.g>
        ))}
      </AnimatePresence>

      {rows.map(({ id, y }) => {
        const mean = average.methods.find((method) => method.id === id)![measure];
        const values = epochs.map(({ methods: results }) => results.find((method) => method.id === id)![measure]);
        const isDimmed = highlighted !== null && !highlighted.includes(id);
        return (
          <motion.g key={id} initial={false} animate={{ y: TOP + y }} transition={glide}>
            <g
              tabIndex={0}
              role="img"
              aria-label={`${nameOf(id)} : ${formatEstimate(mean)} en moyenne. ${values.map((value, i) => `${epochs[i].year} : ${formatEstimate(value)}`).join('. ')}.`}
              className="fading"
              style={{ opacity: isDimmed ? dimmed : 1 }}
              onPointerMove={(event) => setHover({ id, epoch: nearestEpoch(event, values.map(({ value }) => x(value))) })}
              onFocus={() => setHover({ id, epoch: 0 })}
              onBlur={() => setHover(null)}
              onKeyDown={(event) => {
                const step = arrowStep(event);
                if (!step) return;
                event.preventDefault();
                setHover((known) => ({ id, epoch: ((known?.epoch ?? 0) + step + epochs.length) % epochs.length }));
              }}
            >
              {/* Toute la ligne réagit : pas besoin de viser un point de 6 px. */}
              <rect x={COLUMNS.tie} y={-rowHeight / 2} width={size.width - COLUMNS.tie} height={rowHeight} fill="transparent" />
              <text x={COLUMNS.tie + 8} dominantBaseline="central" className="fill-ink text-[16px]">
                {nameOf(id)}
              </text>

              <motion.line
                initial={false}
                animate={{ x1: x(mean.value - mean.margin), x2: x(mean.value + mean.margin) }}
                transition={glide}
                y1={-6}
                y2={-6}
                className="stroke-ink"
                strokeWidth={2}
              />
              {/* Deux butées : la marge reste visible même quand elle dépasse à peine du point. */}
              {[-1, 1].map((side) => (
                <motion.line
                  key={side}
                  initial={false}
                  animate={{ x1: x(mean.value + side * mean.margin), x2: x(mean.value + side * mean.margin) }}
                  transition={glide}
                  y1={-11}
                  y2={-1}
                  className="stroke-ink"
                  strokeWidth={2}
                />
              ))}
              <motion.circle
                initial={false}
                animate={{ cx: x(mean.value) }}
                transition={glide}
                cy={-6}
                r={meanRadius}
                className="fill-ink"
              />
              {values.map(({ value }, i) => {
                const isSameYear = hover?.epoch === i;
                return (
                  <motion.circle
                    key={epochs[i].year}
                    initial={false}
                    animate={{ cx: x(value) }}
                    transition={glide}
                    cy={13}
                    r={hover?.id === id && isSameYear ? 5 : 3.5}
                    className={hover === null || !isSameYear ? 'fill-muted' : 'fill-ink'}
                    opacity={hover === null || isSameYear ? 1 : 0.4}
                  />
                );
              })}
              {hover?.id === id && (
                <EpochLabel
                  position={x(values[hover.epoch].value)}
                  limit={right}
                  text={`${epochs[hover.epoch].year} : ${formatEstimate(values[hover.epoch])}`}
                />
              )}

              <AnimatePresence initial={false}>
                <motion.text
                  key={measure}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.3, delay: glide.duration * 0.7 } }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                  x={size.width}
                  textAnchor="end"
                  dominantBaseline="central"
                  className="fill-ink text-[16px]"
                >
                  {formatMeasure(mean.value)}
                  <tspan className="fill-muted text-[14px]"> ± {formatMeasure(mean.margin)}</tspan>
                </motion.text>
              </AnimatePresence>
            </g>
          </motion.g>
        );
      })}
    </svg>
  );
}

/** L'année et sa valeur, à côté du point, du côté où il reste de la place. */
function EpochLabel({ position, limit, text }: { position: number; limit: number; text: string }) {
  const fits = position + 170 < limit;
  return (
    <text
      x={position + (fits ? 12 : -12)}
      y={14}
      textAnchor={fits ? 'start' : 'end'}
      dominantBaseline="central"
      className="pointer-events-none fill-ink stroke-ground [paint-order:stroke]"
      strokeWidth={6}
      strokeLinejoin="round"
    >
      {text}
    </text>
  );
}

function nearestEpoch(event: PointerEvent<SVGGElement>, positions: readonly number[]): number {
  const pointer = event.clientX - event.currentTarget.ownerSVGElement!.getBoundingClientRect().left;
  return positions.reduce((best, position, i) =>
    Math.abs(position - pointer) < Math.abs(positions[best] - pointer) ? i : best, 0);
}

function arrowStep({ key }: KeyboardEvent): number {
  return key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
}
