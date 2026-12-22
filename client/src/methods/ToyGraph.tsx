import { toyGraph } from '@engine/graph/toyGraph';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { formatMeasure } from '@/lib/format';
import type { Point } from '@/researcher/circle';
import type { Focus, Pair } from './steps';

interface ToyGraphProps {
  size: { width: number; height: number };
  pair: Pair;
  focus: Focus;
  /** La marche à dessiner, parmi celles de l'étape. */
  walk: number[] | null;
  /** Le premier sommet d'une nouvelle paire, en attendant le second. */
  picking: number | null;
  onPick: (vertex: number) => void;
}

/** Positions relatives : un losange, puis une tige. L'unité est la distance entre 1 et 4, divisée par 2. */
const PLACES: Record<number, Point> = {
  1: { x: 0, y: 0 },
  2: { x: 1, y: -0.85 },
  3: { x: 1, y: 0.85 },
  4: { x: 2, y: 0 },
  5: { x: 3.1, y: 0 },
};
const VERTICES = [1, 2, 3, 4, 5];
const EDGES = VERTICES.flatMap((u) => [...toyGraph.neighborsOf(u)].filter((v) => u < v).map((v) => [u, v] as const));

/** Le petit graphe. Le bleu désigne la paire, le blanc ce que l'étape en cours regarde. */
export function ToyGraph({ size, pair, focus, walk, picking, onPick }: ToyGraphProps) {
  const unit = Math.min((size.width - 110) / 3.1, (size.height - 190) / 1.7, 300);
  const radius = Math.max(24, unit * 0.13);
  const at = (vertex: number): Point => ({
    x: size.width / 2 + (PLACES[vertex].x - 1.55) * unit,
    y: size.height / 2 + PLACES[vertex].y * unit,
  });
  const isEdgeLit = (a: number, b: number) =>
    focus.edges.some(([u, v]) => (u === a && v === b) || (u === b && v === a));
  const isPicking = picking !== null;
  /** Déjà relié au premier sommet choisi : cette paire n'a rien à prédire. */
  const isRuledOut = (vertex: number) => isPicking && toyGraph.hasEdge(picking, vertex);

  return (
    <svg width={size.width} height={size.height} className="block" role="group" aria-label="Petit graphe à 5 sommets">
      {EDGES.map(([a, b]) => {
        const lit = isEdgeLit(a, b) && !isPicking;
        return (
          <line
            key={`${a}-${b}`}
            x1={at(a).x}
            y1={at(a).y}
            x2={at(b).x}
            y2={at(b).y}
            className={`transition-[stroke] duration-200 motion-reduce:transition-none ${lit ? 'stroke-ink' : 'stroke-muted'}`}
            strokeWidth={lit ? 4 : 1.5}
            opacity={lit ? 1 : 0.6}
          />
        );
      })}

      {!isPicking && <PairLink from={at(pair[0])} to={at(pair[1])} isBlocked={pair[0] === 1 && pair[1] === 5} />}
      {!isPicking && walk && <Walk points={walk.map(at)} vertices={walk} radius={radius} />}

      {VERTICES.map((vertex) => {
        const isInPair = isPicking ? vertex === picking : pair.includes(vertex);
        const isLit = !isPicking && (focus.vertices.includes(vertex) || (walk?.includes(vertex) ?? false));
        const isAllowed = !isRuledOut(vertex);
        const gauge = isPicking ? undefined : focus.gauges?.[vertex];
        const note = isPicking ? undefined : focus.notes[vertex];
        const fill = isLit && !isInPair ? 'fill-ink' : 'fill-ground';
        const stroke = isInPair
          ? 'stroke-predicted'
          : !isAllowed
            ? 'stroke-line'
            : isLit || isPicking
              ? 'stroke-ink'
              : 'stroke-muted';
        return (
          <Vertex
            key={vertex}
            vertex={vertex}
            center={at(vertex)}
            isPressed={isInPair}
            isDisabled={!isAllowed}
            radius={radius}
            onPick={() => onPick(vertex)}
          >
            <circle r={radius} className={`${fill} ${stroke}`} strokeWidth={isInPair ? 4 : 2} />
            {gauge !== undefined && <Gauge radius={radius} value={gauge} />}
            <text
              textAnchor="middle"
              dominantBaseline="central"
              className={`text-[22px] font-semibold ${!isAllowed ? 'fill-muted' : isLit && !isInPair ? 'fill-ground' : 'fill-ink'}`}
            >
              {vertex}
            </text>
            {(note ?? gauge) !== undefined && (
              // Au-dessus du sommet 2, en dessous des autres : jamais sur une arête.
              <text
                y={(vertex === 2 ? -1 : 1) * (radius + (gauge === undefined ? 23 : 32))}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-ink stroke-ground text-[18px] [paint-order:stroke]"
                strokeWidth={6}
              >
                {note ?? (gauge === 0 ? '0' : formatMeasure(gauge!))}
              </text>
            )}
          </Vertex>
        );
      })}
    </svg>
  );
}

interface VertexProps {
  vertex: number;
  center: Point;
  isPressed: boolean;
  isDisabled: boolean;
  radius: number;
  onPick: () => void;
  children: ReactNode;
}

function Vertex({ vertex, center, isPressed, isDisabled, radius, onPick, children }: VertexProps) {
  return (
    <g
      transform={`translate(${center.x} ${center.y})`}
      role="button"
      tabIndex={0}
      aria-label={`Sommet ${vertex}`}
      aria-pressed={isPressed}
      aria-disabled={isDisabled}
      className={`group outline-none ${isDisabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
      onClick={onPick}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onPick();
      }}
    >
      {/* Le focus du clavier : un anneau, à la forme du sommet. */}
      <circle
        r={radius + 16}
        fill="none"
        className="stroke-ink opacity-0 group-focus-visible:opacity-100"
        strokeWidth={2}
      />
      {children}
    </g>
  );
}

/** La collaboration à prédire, dans le même bleu pointillé que sur l'écran Chercheur. */
function PairLink({ from, to, isBlocked }: { from: Point; to: Point; isBlocked: boolean }) {
  // Entre 1 et 5, le sommet 4 est sur la ligne droite : on passe au-dessus.
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - (isBlocked ? (to.x - from.x) * 0.3 : 0) };
  return (
    <path
      d={`M${from.x} ${from.y} Q${middle.x} ${middle.y} ${to.x} ${to.y}`}
      fill="none"
      className="stroke-predicted"
      strokeWidth={3}
      strokeDasharray="2 9"
      strokeLinecap="round"
    />
  );
}

/** Une probabilité, comme la part remplie d'un anneau. */
function Gauge({ radius, value }: { radius: number; value: number }) {
  const isInstant = useReducedMotion();
  const ring = { r: radius + 8, fill: 'none', strokeWidth: 6 };
  return (
    <>
      <circle {...ring} className="stroke-line" />
      <motion.circle
        {...ring}
        className="stroke-ink"
        transform="rotate(-90)"
        initial={false}
        animate={{ pathLength: value }}
        transition={{ duration: isInstant ? 0 : 0.35 }}
        // Sans cela, une probabilité nulle laisserait un point.
        opacity={value > 0 ? 1 : 0}
      />
    </>
  );
}

/**
 * Une marche, pas à pas. Chaque pas est décalé sur sa gauche : un aller et un
 * retour sur la même arête restent donc visibles tous les deux.
 */
function Walk({ points, vertices, radius }: { points: Point[]; vertices: number[]; radius: number }) {
  const uses = new Map<string, number>();
  return (
    <g className="stroke-ink" strokeWidth={3} fill="none">
      <defs>
        <marker id="pas" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10z" className="fill-ink" stroke="none" />
        </marker>
      </defs>
      {points.slice(1).map((to, i) => {
        const from = points[i];
        const key = `${vertices[i]}-${vertices[i + 1]}`;
        const use = uses.get(key) ?? 0;
        uses.set(key, use + 1);
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        const [dx, dy] = [(to.x - from.x) / length, (to.y - from.y) / length];
        const shift = 7 + use * 9;
        const margin = radius + 6;
        return (
          <line
            key={i}
            x1={from.x + dx * margin + dy * shift}
            y1={from.y + dy * margin - dx * shift}
            x2={to.x - dx * margin + dy * shift}
            y2={to.y - dy * margin - dx * shift}
            markerEnd="url(#pas)"
          />
        );
      })}
    </g>
  );
}
