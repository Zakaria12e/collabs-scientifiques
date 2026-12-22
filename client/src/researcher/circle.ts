/** Géométrie du cercle : angles en radians, 0 à droite, dans le sens des aiguilles d'une montre. */

export const TURN = 2 * Math.PI;

export interface Point {
  x: number;
  y: number;
}

export interface Label {
  text: string;
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
}

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Taille d'un numéro écrit en 14 px, chiffres tabulaires. */
const CHARACTER_WIDTH = 8.6;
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

/** Place un texte à l'extérieur du cercle, en face d'un sommet. */
export function labelAt(center: Point, radius: number, angle: number, nodeRadius: number, text: string): Label {
  const cosine = Math.cos(angle);
  const distance = radius + nodeRadius + LABEL_GAP + (LABEL_HEIGHT / 2) * Math.abs(Math.sin(angle));
  const { x, y } = pointAt(center, distance, angle);
  return { text, x, y, anchor: cosine > 0.3 ? 'start' : cosine < -0.3 ? 'end' : 'middle' };
}

export function labelBox({ text, x, y, anchor }: Label): Box {
  const width = text.length * CHARACTER_WIDTH + LABEL_PADDING;
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return { left, right: left + width, top: y - LABEL_HEIGHT / 2, bottom: y + LABEL_HEIGHT / 2 };
}

export function nodeBox({ x, y }: Point, radius: number): Box {
  return { left: x - radius, right: x + radius, top: y - radius, bottom: y + radius };
}

export const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * Écarte des angles trop proches en les déplaçant le moins possible.
 *
 * `desired` est trié dans l'ordre du cercle, et cet ordre est conservé.
 * `gaps[i]` est l'écart minimal entre l'élément i et le suivant, le dernier
 * étant suivi du premier. C'est une régression isotone (algorithme PAVA) :
 * elle minimise la somme des carrés des déplacements.
 */
export function spread(desired: readonly number[], gaps: readonly number[]): number[] {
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

  const blocks: { sum: number; size: number }[] = [];
  indexes.forEach((i, k) => {
    const unwrapped = angles[i] + (i <= cut ? TURN : 0);
    blocks.push({ sum: unwrapped - offsets[k], size: 1 });
    while (blocks.length > 1) {
      const [previous, last] = blocks.slice(-2);
      if (previous.sum / previous.size <= last.sum / last.size) break;
      blocks.splice(-2, 2, { sum: previous.sum + last.sum, size: previous.size + last.size });
    }
  });
  let placed = blocks.flatMap(({ sum, size }) => new Array<number>(size).fill(sum / size)).map((z, k) => z + offsets[k]);

  // Le dernier ne doit pas rattraper le premier. Sinon, on répartit tout le cercle.
  if (placed[n - 1] + gaps[indexes[n - 1]] > placed[0] + TURN + 1e-9) {
    const scale = Math.min(1, TURN / needed);
    const slack = Math.max(0, TURN - needed) / n;
    placed = offsets.map((offset, k) => placed[0] + offset * scale + slack * k);
  }

  const result = new Array<number>(n);
  indexes.forEach((i, k) => (result[i] = normalize(placed[k])));
  return result;
}
