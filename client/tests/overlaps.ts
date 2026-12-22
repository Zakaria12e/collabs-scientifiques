import { labelBox, nodeBox, overlaps } from '../src/researcher/circle';
import { CENTER_RADIUS, type Layout, type PlacedNode } from '../src/researcher/layout';

/** Zone du graphe pour des écrans de 1920×1080 et 1366×768. */
export const sizes = [
  { width: 1540, height: 960 },
  { width: 986, height: 648 },
];

export const boxesOf = (node: PlacedNode) => [
  nodeBox(node, node.radius),
  ...(node.label ? [labelBox(node.label)] : []),
];

export function overlappingPairs({ center, collaborators, predictions, arrivals }: Layout): string[] {
  const nodes = [
    { id: 'centre', boxes: [nodeBox(center, CENTER_RADIUS)] },
    ...[...collaborators, ...predictions, ...arrivals].map((n) => ({ id: String(n.id), boxes: boxesOf(n) })),
  ];
  return nodes.flatMap((a, i) =>
    nodes.slice(i + 1).filter((b) => a.boxes.some((x) => b.boxes.some((y) => overlaps(x, y)))).map((b) => `${a.id} / ${b.id}`),
  );
}
