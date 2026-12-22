import { useState, type KeyboardEvent, type ReactNode, type SVGProps } from 'react';
import type { Profile } from '@/api/types';
import { labelAt, type Label, type Point } from './circle';
import type { Highlight, Target } from './highlight';
import { CENTER_RADIUS, type Layout, type PlacedArrival, type PlacedNode, type Size } from './layout';

interface NetworkGraphProps {
  profile: Profile;
  layout: Layout;
  size: Size;
  isRevealed: boolean;
  highlight: Highlight | null;
  onTarget: (target: Target | null) => void;
  onSelect: (id: number) => void;
}

/** Ce qui n'est pas concerné par le survol s'éteint presque. */
const DIMMED = 0.14;

/**
 * Le réseau d'un chercheur. Tout est déjà placé par `computeLayout` : ce
 * composant ne fait que dessiner.
 */
export function NetworkGraph(props: NetworkGraphProps) {
  const { profile, layout, size, isRevealed, highlight, onTarget, onSelect } = props;
  const { center, rings, collaborators, predictions, arrivals } = layout;
  const position = new Map(collaborators.map((node) => [node.id, node]));
  const isLit = (id: number) => !highlight || highlight.lit.has(id);
  const opacityOf = (id: number) => (isLit(id) ? 1 : DIMMED);
  /** Les liens du réseau passent à l'arrière-plan pendant un survol. */
  const background = highlight ? DIMMED : 1;
  // Plus il y a de liens entre collaborateurs, plus chacun doit être discret.
  const edgeOpacity = Math.max(0.12, Math.min(0.3, 6 / Math.max(1, profile.edges.length) ** 0.75));

  return (
    <svg
      width={size.width}
      height={size.height}
      className="block"
      role="group"
      aria-label={`Réseau du chercheur ${profile.id}`}
      onMouseLeave={() => onTarget(null)}
    >
      {[rings.first, rings.second, rings.third].map(
        (radius) =>
          radius !== null && (
            <circle key={radius} cx={center.x} cy={center.y} r={radius} fill="none" className="stroke-line" />
          ),
      )}

      <g opacity={background} className="stroke-ink">
        {profile.edges.map(({ source, target }) => (
          <Line key={`${source}-${target}`} from={position.get(source)!} to={position.get(target)!} opacity={edgeOpacity} />
        ))}
        {collaborators.map((node) => (
          <Line key={node.id} from={center} to={node} opacity={0.4} />
        ))}
      </g>

      {predictions.map((node, i) => (
        <Line
          key={node.id}
          from={center}
          to={node}
          className="stroke-predicted"
          strokeWidth={2}
          strokeDasharray="2 7"
          // Un décalage par trait : sans lui, les points alignés dessinent des arcs près du centre.
          strokeDashoffset={i * 4}
          strokeLinecap="round"
          opacity={isRevealed && highlight?.target.id !== node.id ? 0.35 * opacityOf(node.id) : opacityOf(node.id)}
        />
      ))}
      {arrivals.map((node) => (
        <Line key={node.id} from={center} to={node} className={arrivalStroke(node)} strokeWidth={node.collaboration.status === 'predicted' ? 2.5 : 1.5} opacity={opacityOf(node.id)} />
      ))}

      {highlight?.edges.map(([from, to], i) => (
        <Line key={i} from={from} to={to} className="stroke-ink" strokeWidth={1.5} />
      ))}
      {highlight?.relays.map((relay) => (
        <circle key={relay.id} cx={relay.x} cy={relay.y} r={4} className="fill-ground stroke-ink" strokeWidth={1.5} />
      ))}

      <CollaboratorNodes {...props} opacityOf={opacityOf} />

      {predictions.map((node) => (
        <Node
          key={node.id}
          node={node}
          name={`Prédiction ${node.id}`}
          opacity={isRevealed && highlight?.target.id !== node.id ? Math.min(0.45, opacityOf(node.id)) : opacityOf(node.id)}
          onTarget={(on) => onTarget(on ? { kind: 'prediction', id: node.id } : null)}
          onSelect={() => onSelect(node.id)}
        >
          <circle cx={node.x} cy={node.y} r={node.radius} className="fill-predicted" />
        </Node>
      ))}
      {arrivals.map((node) => (
        <Node
          key={node.id}
          node={node}
          name={`Nouvelle collaboration avec ${node.id}`}
          opacity={opacityOf(node.id)}
          onTarget={(on) => onTarget(on ? { kind: 'arrival', id: node.id } : null)}
          onSelect={() => onSelect(node.id)}
        >
          <ArrivalMark node={node} />
        </Node>
      ))}

      <circle cx={center.x} cy={center.y} r={CENTER_RADIUS} className="fill-ink stroke-ground" strokeWidth={4} />

      {/* Un contour noir détache chaque numéro des traits qui passent dessous. */}
      <g className="pointer-events-none stroke-ground text-[14px] select-none [paint-order:stroke]" strokeWidth={6} strokeLinejoin="round">
        {predictions.map(({ id, label }) => (
          <Text key={id} label={label} className={isRevealed ? 'fill-muted' : 'fill-ink'} opacity={opacityOf(id)} />
        ))}
        {arrivals.map(({ id, label, collaboration }) => (
          <Text
            key={id}
            // Pendant un survol, les rangs s'effacent devant le numéro survolé.
            label={highlight && collaboration.status !== 'predicted' ? null : label}
            className={collaboration.status === 'predicted' ? 'fill-confirmed' : 'fill-missed'}
            opacity={opacityOf(id)}
          />
        ))}
        <HoverLabel layout={layout} highlight={highlight} />
        <Text
          label={{ text: String(profile.id), x: center.x, y: center.y + CENTER_RADIUS + 16, anchor: 'middle' }}
          className="fill-ink font-semibold"
        />
      </g>
    </svg>
  );
}

/**
 * Les collaborateurs. Au clavier, le cercle entier ne prend qu'un arrêt de
 * tabulation, puis les flèches passent d'un collaborateur au suivant.
 */
function CollaboratorNodes({
  layout: { collaborators },
  opacityOf,
  onTarget,
  onSelect,
}: NetworkGraphProps & { opacityOf: (id: number) => number }) {
  const [current, setCurrent] = useState(0);
  const active = Math.min(current, collaborators.length - 1);

  const move = (event: KeyboardEvent<SVGGElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (active + step + collaborators.length) % collaborators.length;
    setCurrent(next);
    (event.currentTarget.children[next] as SVGGElement).focus();
  };

  return (
    <g onKeyDown={move}>
      {collaborators.map((node, i) => (
        <Node
          key={node.id}
          node={node}
          name={`Collaborateur ${node.id}`}
          opacity={opacityOf(node.id)}
          tabIndex={i === active ? 0 : -1}
          onTarget={(on) => onTarget(on ? { kind: 'collaborator', id: node.id } : null)}
          onSelect={() => onSelect(node.id)}
        >
          <circle cx={node.x} cy={node.y} r={node.radius} className="fill-ink" />
        </Node>
      ))}
    </g>
  );
}

interface NodeProps {
  node: PlacedNode;
  name: string;
  opacity: number;
  tabIndex?: number;
  onTarget: (on: boolean) => void;
  onSelect: () => void;
  children: ReactNode;
}

/** Un sommet cliquable. Les prédictions s'atteignent au clavier par la liste. */
function Node({ node, name, opacity, tabIndex = -1, onTarget, onSelect, children }: NodeProps) {
  return (
    <g
      role="button"
      aria-label={name}
      tabIndex={tabIndex}
      opacity={opacity}
      className="cursor-pointer"
      onMouseEnter={() => onTarget(true)}
      onFocus={() => onTarget(true)}
      onBlur={() => onTarget(false)}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onSelect();
      }}
    >
      {/* Une zone plus large que le point, pour le viser sans effort. */}
      <circle cx={node.x} cy={node.y} r={Math.max(10, node.radius + 4)} fill="transparent" />
      {children}
    </g>
  );
}

const arrivalStroke = ({ collaboration: { status } }: PlacedArrival) =>
  status === 'predicted' ? 'stroke-confirmed' : status === 'newcomer' ? 'stroke-muted' : 'stroke-missed';

/** Confirmée : disque plein et coche. Manquée ou nouvel auteur : contour vide. */
function ArrivalMark({ node }: { node: PlacedArrival }) {
  const { x, y, radius } = node;
  if (node.collaboration.status !== 'predicted') {
    return <circle cx={x} cy={y} r={radius} strokeWidth={2} className={`fill-ground ${arrivalStroke(node)}`} />;
  }
  return (
    <>
      <circle cx={x} cy={y} r={radius} className="fill-confirmed" />
      <path
        d={`M${x - radius * 0.42} ${y + radius * 0.04} l${radius * 0.3} ${radius * 0.32} l${radius * 0.56} ${-radius * 0.66}`}
        fill="none"
        strokeWidth={1.8}
        className="stroke-ground"
      />
    </>
  );
}

/** Le numéro d'un collaborateur, ou d'une collaboration manquée, seulement au survol. */
function HoverLabel({ layout, highlight }: { layout: Layout; highlight: Highlight | null }) {
  if (!highlight) return null;
  const { target } = highlight;
  const node =
    target.kind === 'collaborator'
      ? layout.collaborators.find(({ id }) => id === target.id)
      : layout.arrivals.find(({ id, collaboration }) => id === target.id && collaboration.status !== 'predicted');
  if (!node) return null;
  const label = labelAt(layout.center, layout.rings.first, node.angle, node.radius, String(node.id));
  return <Text label={label} className="fill-ink" />;
}

function Text({
  label,
  ...props
}: { label: Label | null } & Omit<SVGProps<SVGTextElement>, 'x' | 'y'>) {
  if (!label) return null;
  return (
    <text x={label.x} y={label.y} textAnchor={label.anchor} dominantBaseline="central" {...props}>
      {label.text}
    </text>
  );
}

function Line({
  from,
  to,
  ...props
}: { from: Point; to: Point } & Omit<SVGProps<SVGLineElement>, 'from' | 'to'>) {
  return <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} {...props} />;
}
