/** Géométrie du cercle : angles en radians, 0 à droite, dans le sens des aiguilles d'une montre. */

export const TURN = 2 * Math.PI;

export interface Point {
  x: number;
  y: number;
}

/** Un texte, donné par son centre. */
export interface Label extends Point {
  text: string;
  width: number;
}

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Taille d'un numéro écrit en 14 px, chiffres tabulaires. */
const CHARACTER_WIDTH = 8.4;
const LABEL_HEIGHT = 17;
/** Deux numéros voisins ne se touchent pas : il reste au moins cet espace entre eux. */
const LABEL_PADDING = 6;
/** Distance entre le bord d'un sommet et son numéro. */
const LABEL_GAP = 8;

export function pointAt(center: Point, radius: number, angle: number): Point {
  return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
}

export const normalize = (angle: number) => ((angle % TURN) + TURN) % TURN;

/** Direction moyenne de plusieurs angles, ou `null` s'ils s'annulent. */
export function meanAngle(angles: readonly number[]): number | null {
  const x = angles.reduce((sum, angle) => sum + Math.cos(angle), 0);
  const y = angles.reduce((sum, angle) => sum + Math.sin(angle), 0);
  return Math.hypot(x, y) < 1e-6 ? null : normalize(Math.atan2(y, x));
}

/** Le milieu de la plus grande zone libre entre plusieurs angles. */
export function widestGap(angles: readonly number[]): number {
  if (angles.length === 0) return 0;
  const sorted = angles.map(normalize).sort((a, b) => a - b);
  let best = { start: sorted[sorted.length - 1], width: sorted[0] + TURN - sorted[sorted.length - 1] };
  for (let i = 1; i < sorted.length; i++) {
    const width = sorted[i] - sorted[i - 1];
    if (width > best.width + 1e-9) best = { start: sorted[i - 1], width };
  }
  return normalize(best.start + best.width / 2);
}

/**
 * Place un texte à l'extérieur du cercle, en face d'un sommet : à côté de lui
 * sur les flancs, centré au-dessus ou au-dessous ailleurs. Le passage de l'un à
 * l'autre est continu, donc un numéro ne saute pas quand son sommet se déplace.
 */
export function labelAt(center: Point, radius: number, angle: number, nodeRadius: number, text: string): Label {
  const width = text.length * CHARACTER_WIDTH;
  const distance = radius + nodeRadius + LABEL_GAP + (LABEL_HEIGHT / 2) * Math.abs(Math.sin(angle));
  const { x, y } = pointAt(center, distance, angle);
  const side = Math.max(-1, Math.min(1, Math.cos(angle) / 0.3));
  return { text, width, x: x + (side * width) / 2, y };
}

export function labelBox({ x, y, width }: Label): Box {
  const half = (width + LABEL_PADDING) / 2;
  return { left: x - half, right: x + half, top: y - LABEL_HEIGHT / 2, bottom: y + LABEL_HEIGHT / 2 };
}

export interface Disc extends Point {
  radius: number;
}

/** La place prise à l'écran : un disque pour un sommet, un rectangle pour un texte. */
export type Shape = Disc | Box;

const isDisc = (shape: Shape): shape is Disc => 'radius' in shape;

export function overlaps(a: Shape, b: Shape): boolean {
  if (isDisc(a)) {
    if (isDisc(b)) return Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius;
    // Le point du rectangle le plus proche du centre du disque.
    const x = Math.max(b.left, Math.min(b.right, a.x));
    const y = Math.max(b.top, Math.min(b.bottom, a.y));
    return Math.hypot(a.x - x, a.y - y) < a.radius;
  }
  if (isDisc(b)) return overlaps(b, a);
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

export function boundsOf(shape: Shape): Box {
  if (!isDisc(shape)) return shape;
  const { x, y, radius } = shape;
  return { left: x - radius, right: x + radius, top: y - radius, bottom: y + radius };
}

/**
 * Écarte des angles trop proches en les déplaçant le moins possible.
 *
 * `desired` est trié dans l'ordre du cercle, et cet ordre est conservé.
 * `gaps[i]` est l'écart minimal entre l'élément i et le suivant, le dernier
 * étant suivi du premier. C'est une régression isotone (algorithme PAVA) :
 * elle minimise la somme des carrés des déplacements, chacun compté selon son
 * poids. Un élément de grand poids reste presque à sa place.
 */
export function spread(
  desired: readonly number[],
  gaps: readonly number[],
  weights: readonly number[] = desired.map(() => 1),
): number[] {
  const n = desired.length;
  if (n < 2) return desired.map(normalize);

  // On ouvre le cercle là où il y a le plus de place.
  const angles = desired.map(normalize);
  const following = (i: number) => (i + 1 < n ? angles[i + 1] - angles[i] : angles[0] + TURN - angles[n - 1]);
  let cut = 0;
  for (let i = 1; i < n; i++) if (following(i) > following(cut)) cut = i;
  const indexes = Array.from({ length: n }, (_, k) => (cut + 1 + k) % n);

  const offsets = [0];
  for (let k = 1; k < n; k++) offsets.push(offsets[k - 1] + gaps[indexes[k - 1]]);
  const needed = offsets[n - 1] + gaps[indexes[n - 1]];

  const blocks: { sum: number; weight: number; size: number }[] = [];
  indexes.forEach((i, k) => {
    const unwrapped = angles[i] + (i <= cut ? TURN : 0);
    blocks.push({ sum: (unwrapped - offsets[k]) * weights[i], weight: weights[i], size: 1 });
    while (blocks.length > 1) {
      const [previous, last] = blocks.slice(-2);
      if (previous.sum / previous.weight <= last.sum / last.weight) break;
      blocks.splice(-2, 2, {
        sum: previous.sum + last.sum,
        weight: previous.weight + last.weight,
        size: previous.size + last.size,
      });
    }
  });
  let placed = blocks
    .flatMap(({ sum, weight, size }) => new Array<number>(size).fill(sum / weight))
    .map((z, k) => z + offsets[k]);

  // Le dernier ne doit pas rattraper le premier. Sinon, on répartit tout le cercle.
  if (placed[n - 1] + gaps[indexes[n - 1]] > placed[0] + TURN + 1e-9) {
    const scale = Math.min(1, TURN / needed);
    const slack = Math.max(0, TURN - needed) / n;
    const even = offsets.map((offset, k) => offset * scale + slack * k);
    // On tourne l'ensemble pour rester, en moyenne, le plus près possible des places voulues.
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    const turn = indexes.reduce((sum, i, k) => sum + weights[i] * (angles[i] + (i <= cut ? TURN : 0) - even[k]), 0);
    placed = even.map((angle) => angle + turn / totalWeight);
  }

  const result = new Array<number>(n);
  indexes.forEach((i, k) => (result[i] = normalize(placed[k])));
  return result;
}
