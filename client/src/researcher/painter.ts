import { labelAt, pointAt, type Point } from './circle';
import type { Actor, Scene, Tone } from './scene';

/**
 * Écrit une scène dans le SVG.
 *
 * React crée les éléments, une fois par animation. Ensuite, seules leurs
 * positions et leurs opacités changent, à chaque image : on les écrit
 * directement, sans repasser par React, pour rester fluide.
 */
export class Painter {
  private readonly rings: SVGCircleElement[];
  private readonly layers: Layer[];
  private readonly edges: { key: string; line: SVGLineElement }[];

  constructor(svg: SVGSVGElement) {
    const collect = <T extends Element>(name: string) =>
      new Map([...svg.querySelectorAll<T & HTMLElement>(`[data-${name}]`)].map((e) => [e.dataset[name]!, e as T]));
    this.rings = [...svg.querySelectorAll<SVGCircleElement>('[data-ring]')];
    this.edges = [...collect<SVGLineElement>('edge')].map(([key, line]) => ({ key, line }));
    const labels = collect<SVGTextElement>('label');
    const links = collect<SVGLineElement>('link');
    this.layers = [...collect<SVGGElement>('disc')].map(([key, disc]) => {
      const [tone, id] = key.split('-');
      return { id: Number(id), tone: tone as Tone, disc, label: labels.get(key), link: links.get(key) };
    });
  }

  /**
   * On part des éléments à l'écran, pas de ceux de la scène : ce que la scène ne
   * contient plus doit être effacé, sinon il resterait figé.
   *
   * @param lit une prédiction estompée redevient nette quand on l'allume
   */
  paint(scene: Scene, edgeOpacity: number, lit: ReadonlySet<number> | null): void {
    const { center, rings } = scene;
    [rings.first, rings.second, rings.third].forEach((radius, i) => {
      set(this.rings[i], { cx: center.x, cy: center.y, r: radius, 'stroke-opacity': i === 2 ? rings.thirdPresence : 1 });
    });

    for (const layer of this.layers) paintLayer(layer, scene.actors.get(layer.id), center, lit?.has(layer.id) ?? false);

    for (const { key, line } of this.edges) {
      const edge = scene.edges.get(key);
      const [from, to] = edge ? [scene.actors.get(edge.source), scene.actors.get(edge.target)] : [];
      if (!edge || !from || !to) {
        set(line, { 'stroke-opacity': 0 });
        continue;
      }
      const start = pointAt(center, from.distance, from.angle);
      const end = pointAt(center, to.distance, to.angle);
      set(line, { x1: start.x, y1: start.y, x2: end.x, y2: end.y, 'stroke-opacity': edge.presence * edgeOpacity });
    }
  }
}

/** Un aspect d'un auteur : son disque, son texte et son trait vers le centre. */
interface Layer {
  id: number;
  tone: Tone;
  disc: SVGGElement;
  label: SVGTextElement | undefined;
  link: SVGLineElement | undefined;
}

function paintLayer({ tone, disc, label, link }: Layer, actor: Actor | undefined, center: Point, isBright: boolean) {
  const value = actor?.tones[tone] ?? 0;
  const presence = isBright && value > 0 ? 1 : value;
  // Un sommet caché ne doit pas non plus réagir à la souris.
  set(disc, { opacity: presence, visibility: presence > 0 ? 'visible' : 'hidden' });
  // Un numéro doit rester lisible quand son sommet s'estompe. `opacity` est pris par le survol.
  const strength = Math.min(1, presence * 1.4);
  if (label) set(label, { 'fill-opacity': strength, 'stroke-opacity': strength });
  // Le trait vert se remplit depuis le centre, avant même que le sommet ne change de couleur.
  const isSolid = tone === 'confirmed';
  const reach = actor?.reach ?? 0;
  if (link) set(link, { 'stroke-opacity': isSolid ? Number(reach > 0) : presence * LINK_OPACITY[tone] });
  if (!actor) return;

  const point = pointAt(center, actor.distance, actor.angle);
  set(disc, { transform: `translate(${point.x} ${point.y}) scale(${actor.size})` });
  if (label) {
    const { x, y } = labelAt(center, actor.distance, actor.angle, actor.size, actor.labels[tone] ?? label.textContent);
    set(label, { x, y });
  }
  if (link) {
    const end = isSolid ? pointAt(center, actor.distance * reach, actor.angle) : point;
    set(link, { x1: center.x, y1: center.y, x2: end.x, y2: end.y });
  }
}

/** Le vert ressort en premier ; une collaboration manquée reste discrète. */
const LINK_OPACITY: Record<Exclude<Tone, 'confirmed'>, number> = {
  known: 0.4,
  predicted: 1,
  missed: 0.45,
  newcomer: 0.45,
};

function set(element: Element, attributes: Record<string, number | string>): void {
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, typeof value === 'number' ? value.toFixed(3) : value);
  }
}
