import type { Graph } from './graph.ts';

/** Écart accepté entre A·x et λ·x, relativement à λ. */
const TOLERANCE = 1e-6;
const MAX_ITERATIONS = 10_000;

/** Produit y = A·x, où A est la matrice d'adjacence. Elle n'est jamais construite. */
export function multiplyByAdjacency(graph: Graph, x: Float64Array): Float64Array {
  const { offsets, targets } = graph;
  const y = new Float64Array(x.length);
  for (let w = 0; w < x.length; w++) {
    const value = x[w];
    // Au début d'une propagation, presque tous les sommets valent encore 0.
    if (value === 0) continue;
    // w donne sa valeur à tous ses voisins. A est symétrique : c'est bien A·x.
    for (let i = offsets[w]; i < offsets[w + 1]; i++) y[targets[i]] += value;
  }
  return y;
}

// Un graphe ne change jamais : λ₁ n'est calculé qu'une fois par année T.
const cache = new WeakMap<Graph, number>();

/** λ₁, la plus grande valeur propre de la matrice d'adjacence. */
export function largestEigenvalue(graph: Graph): number {
  let eigenvalue = cache.get(graph);
  if (eigenvalue === undefined) {
    eigenvalue = powerIteration(graph);
    cache.set(graph, eigenvalue);
  }
  return eigenvalue;
}

/** Reprend une valeur de λ₁ calculée plus tôt sur ce même graphe. */
export function rememberEigenvalue(graph: Graph, eigenvalue: number): void {
  cache.set(graph, eigenvalue);
}

/**
 * Méthode de la puissance : x est multiplié par la matrice, encore et encore,
 * et s'aligne sur le vecteur propre de λ₁.
 *
 * On itère avec A + I plutôt qu'avec A. Les vecteurs propres sont les mêmes et
 * les valeurs propres sont décalées de 1, ce qui assure la convergence même si
 * le graphe est biparti (dans ce cas -λ₁ est aussi une valeur propre de A).
 */
function powerIteration(graph: Graph): number {
  const n = graph.vertexCount;
  if (graph.edgeCount === 0) return 0;

  let x: Float64Array = new Float64Array(n).fill(1 / Math.sqrt(n));
  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    const y = multiplyByAdjacency(graph, x);

    // Quotient de Rayleigh xᵀAx : x est de norme 1.
    let eigenvalue = 0;
    for (let v = 0; v < n; v++) eigenvalue += x[v] * y[v];

    let squaredGap = 0;
    let squaredNorm = 0;
    for (let v = 0; v < n; v++) {
      squaredGap += (y[v] - eigenvalue * x[v]) ** 2;
      y[v] += x[v];
      squaredNorm += y[v] * y[v];
    }
    // A est symétrique : l'erreur sur λ₁ est alors de l'ordre du carré de cet écart.
    if (Math.sqrt(squaredGap) <= TOLERANCE * eigenvalue) return eigenvalue;

    const norm = Math.sqrt(squaredNorm);
    for (let v = 0; v < n; v++) y[v] /= norm;
    x = y;
  }
  throw new Error(`λ₁ n'a pas convergé en ${MAX_ITERATIONS} itérations.`);
}
