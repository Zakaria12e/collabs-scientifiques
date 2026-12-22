import { labelBox, overlaps, type Shape } from '../src/researcher/circle';
import { CENTER_RADIUS, type Layout, type PlacedNode } from '../src/researcher/layout';

/** Zone du graphe pour des écrans de 1920×1080 et 1366×768. */
export const sizes = [
  { width: 1540, height: 960 },
  { width: 986, height: 648 },
];

/** Un sommet et, s'il en a un, son numéro. */
export const shapesOf = ({ x, y, radius, label }: PlacedNode): Shape[] => [
  { x, y, radius },
  ...(label ? [labelBox(label)] : []),
];

export function overlappingPairs({ center, collaborators, predictions, arrivals }: Layout): string[] {
  const nodes = [
    { id: 'centre', shapes: [{ ...center, radius: CENTER_RADIUS }] as Shape[] },
    ...[...collaborators, ...predictions, ...arrivals].map((node) => ({ id: String(node.id), shapes: shapesOf(node) })),
  ];
  return nodes.flatMap((a, i) =>
    nodes
      .slice(i + 1)
      .filter((b) => a.shapes.some((x) => b.shapes.some((y) => overlaps(x, y))))
      .map((b) => `${a.id} / ${b.id}`),
  );
}
