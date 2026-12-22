import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type SVGProps } from 'react';
import type { Label, Point } from './circle';
import { centerLabel, type Highlight, type Target } from './highlight';
import { CENTER_RADIUS, type Size } from './layout';
import { Painter } from './painter';
import type { Scene, Tone } from './scene';
import type { Player } from './usePlayer';

/** Ce qu'il faut allumer, que ce soit pour un survol ou pour une étape de la soutenance. */
export type Lighting = Omit<Highlight, 'target'>;

interface NetworkGraphProps {
  researcherId: number;
  player: Player;
  size: Size;
  highlight: Lighting | null;
  onTarget: (target: Target | null) => void;
  onSelect: (id: number) => void;
}

/** Du plus discret au plus important : ce qui est dessiné en dernier passe devant. */
const TONES: readonly Tone[] = ['known', 'newcomer', 'missed', 'predicted', 'confirmed'];

/** Ce qui n'est pas concerné par le survol s'éteint presque. */
const DIMMED = 0.14;

/** Un auteur à dessiner, avec tous les aspects qu'il prendra pendant l'animation. */
interface CastMember {
  id: number;
  tones: Tone[];
  labels: Partial<Record<Tone, string>>;
}

/**
 * Le réseau d'un chercheur. React ne crée que les éléments : leurs positions et
 * leurs opacités viennent de la scène en cours, écrite par `Painter`.
 */
export function NetworkGraph({ researcherId, player, size, highlight, onTarget, onSelect }: NetworkGraphProps) {
  const { plan, time, isPlaying } = player;
  const svgRef = useRef<SVGSVGElement>(null);
  const cast = useMemo(() => castOf(plan.scenes), [plan]);
  const edgeKeys = useMemo(() => [...new Set(plan.scenes.flatMap((scene) => [...scene.edges.keys()]))], [plan]);
  const last = plan.scenes[plan.scenes.length - 1];
  // Plus il y a de liens entre collaborateurs, plus chacun doit être discret.
  const edgeOpacity = Math.max(0.12, Math.min(0.3, 6 / Math.max(1, last.edges.size) ** 0.75));
  const lit = highlight?.lit ?? null;

  useLayoutEffect(() => {
    const painter = new Painter(svgRef.current!);
    const paint = () => painter.paint(plan.sceneAt(time.get()), edgeOpacity, lit);
    paint();
    return time.on('change', paint);
  }, [plan, time, edgeOpacity, lit]);

  /** Éteint ce que le survol ne concerne pas. Ce réglage s'ajoute à ceux de la scène. */
  const dimmed = (id: number) => ({ opacity: !highlight || highlight.lit.has(id) ? 1 : DIMMED });
  const background = { opacity: highlight ? DIMMED : 1 };
  /** Ce qu'est un auteur une fois l'animation finie, ou `null` s'il n'est plus à l'écran. */
  const kindOf = ({ id }: CastMember): Target['kind'] | null => {
    const tones = last.actors.get(id)?.tones;
    if (!tones) return null;
    return tones.known ? 'collaborator' : tones.predicted ? 'prediction' : 'arrival';
  };

  return (
    <svg
      ref={svgRef}
      width={size.width}
      height={size.height}
      className={isPlaying ? 'pointer-events-none block' : 'block'}
      role="group"
      aria-label={`Réseau du chercheur ${researcherId}`}
      onMouseLeave={() => onTarget(null)}
    >
      {[1, 2, 3].map((ring) => (
        <circle key={ring} data-ring={ring} fill="none" className="stroke-line" />
      ))}

      <g className="fading stroke-ink" style={background}>
        {edgeKeys.map((key) => (
          <line key={key} data-edge={key} />
        ))}
      </g>
      {TONES.map((tone) => (
        <g key={tone}>
          {cast.map(
            ({ id, tones }, i) =>
              tones.includes(tone) && (
                <line
                  key={id}
                  data-link={`${tone}-${id}`}
                  className={`fading ${LINK_CLASS[tone]}`}
                  style={tone === 'known' ? background : dimmed(id)}
                  // Un décalage par trait : sans lui, les points alignés dessinent des arcs près du centre.
                  strokeDashoffset={tone === 'predicted' ? i * 4 : undefined}
                />
              ),
          )}
        </g>
      ))}

      {highlight?.edges.map(([from, to], i) => <Line key={i} from={from} to={to} />)}
      {highlight?.relays.map(({ id, x, y }) => (
        <circle key={id} cx={x} cy={y} r={4} className="fill-ground stroke-ink" strokeWidth={1.5} />
      ))}

      <Actors cast={cast} kindOf={kindOf} dimmed={dimmed} onTarget={onTarget} onSelect={onSelect} />
      <circle
        cx={last.center.x}
        cy={last.center.y}
        r={CENTER_RADIUS}
        className="fill-ink stroke-ground"
        strokeWidth={4}
      />

      {/* Un contour noir détache chaque numéro des traits qui passent dessous. */}
      <g
        className="pointer-events-none stroke-ground text-[14px] select-none [paint-order:stroke]"
        strokeWidth={6}
        strokeLinejoin="round"
        textAnchor="middle"
      >
        {TONES.map((tone) =>
          cast.map(
            ({ id, labels }) =>
              labels[tone] !== undefined && (
                <text
                  key={`${tone}-${id}`}
                  data-label={`${tone}-${id}`}
                  dominantBaseline="central"
                  className={`fading ${LABEL_CLASS[tone]}`}
                  // Pendant un survol, les textes du premier cercle laissent la place aux numéros des voisins.
                  style={highlight && isInTheWay(tone, highlight.lit.has(id)) ? { opacity: 0 } : dimmed(id)}
                >
                  {labels[tone]}
                </text>
              ),
          ),
        )}
        {highlight?.labels.map((label) => <Text key={label.text} label={label} />)}
        <Text label={centerLabel(last.center, researcherId)} className="font-semibold" />
      </g>
    </svg>
  );
}

/** Un rang s'efface toujours devant un numéro. Une prédiction confirmée ne garde le sien que si elle est survolée. */
const isInTheWay = (tone: Tone, isLit: boolean) => tone === 'missed' || (tone === 'confirmed' && !isLit);

const LINK_CLASS: Record<Tone, string> = {
  known: 'stroke-ink',
  newcomer: 'stroke-muted',
  missed: 'stroke-missed',
  predicted: 'stroke-predicted [stroke-dasharray:2_7] [stroke-linecap:round] [stroke-width:2]',
  confirmed: 'stroke-confirmed [stroke-width:3]',
};

const LABEL_CLASS: Record<Tone, string> = {
  known: 'fill-ink',
  newcomer: 'fill-muted',
  missed: 'fill-missed',
  predicted: 'fill-ink',
  confirmed: 'fill-confirmed',
};

function castOf(scenes: readonly Scene[]): CastMember[] {
  const members = new Map<number, CastMember>();
  for (const { id, tones, labels } of scenes.flatMap((scene) => [...scene.actors.values()])) {
    const known = members.get(id);
    const all = new Set([...(known?.tones ?? []), ...(Object.keys(tones) as Tone[])]);
    members.set(id, {
      id,
      tones: TONES.filter((tone) => all.has(tone)),
      labels: { ...known?.labels, ...labels },
    });
  }
  // L'ordre de dessin : les prédictions et les confirmées passent devant.
  const rank = ({ tones }: CastMember) => TONES.indexOf(tones.at(-1)!);
  return [...members.values()].sort((a, b) => rank(a) - rank(b));
}

interface ActorsProps {
  cast: CastMember[];
  kindOf: (member: CastMember) => Target['kind'] | null;
  dimmed: (id: number) => { opacity: number };
  onTarget: NetworkGraphProps['onTarget'];
  onSelect: NetworkGraphProps['onSelect'];
}

/**
 * Les sommets. Au clavier, le premier cercle ne prend qu'un arrêt de
 * tabulation, puis les flèches passent d'un collaborateur au suivant. Les
 * autres s'atteignent par la liste.
 */
function Actors({ cast, kindOf, dimmed, onTarget, onSelect }: ActorsProps) {
  const [current, setCurrent] = useState(0);
  const collaborators = cast.filter((member) => kindOf(member) === 'collaborator');
  const active = Math.min(current, collaborators.length - 1);

  const move = (event: KeyboardEvent<SVGGElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (active + step + collaborators.length) % collaborators.length;
    setCurrent(next);
    event.currentTarget.querySelector<SVGGElement>(`[data-actor="${collaborators[next].id}"]`)?.focus();
  };

  return (
    <g onKeyDown={move}>
      {cast.map((member) => {
        const { id, tones } = member;
        const kind = kindOf(member);
        return (
          <g
            key={id}
            data-actor={id}
            role="button"
            aria-label={kind ? `${ROLE_NAME[kind]} ${id}` : undefined}
            aria-hidden={kind === null}
            tabIndex={id === collaborators[active]?.id ? 0 : -1}
            className="fading cursor-pointer"
            style={dimmed(id)}
            onMouseEnter={() => kind && onTarget({ kind, id })}
            onFocus={() => kind && onTarget({ kind, id })}
            onBlur={() => onTarget(null)}
            onClick={() => onSelect(id)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onSelect(id);
            }}
          >
            {tones.map((tone) => (
              <g key={tone} data-disc={`${tone}-${id}`}>
                {/* Une zone plus large que le point, pour le viser sans effort. */}
                <circle r={2} fill="transparent" />
                {DISC[tone]}
              </g>
            ))}
          </g>
        );
      })}
    </g>
  );
}

const ROLE_NAME: Record<Target['kind'], string> = {
  collaborator: 'Collaborateur',
  prediction: 'Prédiction',
  arrival: 'Nouvelle collaboration avec',
};

/** Dessinés avec un rayon de 1, puis agrandis. La forme double toujours la couleur. */
const DISC: Record<Tone, ReactNode> = {
  known: <circle r={1} className="fill-ink" />,
  predicted: <circle r={1} className="fill-predicted" />,
  missed: <circle r={0.85} className="fill-ground stroke-missed [stroke-width:0.3]" />,
  newcomer: <circle r={0.85} className="fill-ground stroke-muted [stroke-width:0.3]" />,
  confirmed: (
    <>
      <circle r={1} className="fill-confirmed" />
      <path d="M-0.42 0.04 l0.3 0.32 l0.56 -0.66" fill="none" className="stroke-ground [stroke-width:0.2]" />
    </>
  ),
};

function Text({ label, className = '' }: { label: Label; className?: string }) {
  return (
    <text x={label.x} y={label.y} dominantBaseline="central" className={`fill-ink ${className}`}>
      {label.text}
    </text>
  );
}

function Line({ from, to, ...props }: { from: Point; to: Point } & Omit<SVGProps<SVGLineElement>, 'from' | 'to'>) {
  return <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="stroke-ink" strokeWidth={1.5} {...props} />;
}
