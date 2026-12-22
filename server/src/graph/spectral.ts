import type { Graph } from './graph.ts';

const TOLERANCE = 1e-12;
const MAX_ITERATIONS = 5000;

/** Produit y = A·x, où A est la matrice d'adjacence. Elle n'est jamais construite. */
export function multiplyByAdjacency(graph: Graph, x: Float64Array): Float64Array {
  const y = new Float64Array(graph.vertexCount);
  for (let v = 0; v < graph.vertexCount; v++) {
    const list = graph.neighbors[v];
    let sum = 0;
    // Avec un indice, cette boucle est nettement plus rapide qu'avec for...of.
    for (let i = 0; i < list.length; i++) sum += x[list[i]];
    y[v] = sum;
  }
  return y;
}

// Un graphe ne change jamais : λ₁ n'est calculé qu'une fois pour chacun.
const cache = new WeakMap<Graph, number>();

/**
 * λ₁, la plus grande valeur propre de la matrice d'adjacence, par la méthode
 * de la puissance.
 *
 * On itère avec A + I plutôt qu'avec A. Les vecteurs propres sont les mêmes et
 * les valeurs propres sont décalées de 1, ce qui assure la convergence même si
 * le graphe est biparti (dans ce cas -λ₁ est aussi une valeur propre de A).
 */
export function largestEigenvalue(graph: Graph): number {
  let eigenvalue = cache.get(graph);
  if (eigenvalue === undefined) {
    eigenvalue = powerIteration(graph);
    cache.set(graph, eigenvalue);
  }
  return eigenvalue;
}

function powerIteration(graph: Graph): number {
  const n = graph.vertexCount;
  if (graph.edgeCount === 0) return 0;

  let x: Float64Array = new Float64Array(n).fill(1 / Math.sqrt(n));
  let previous = 0;

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    const y = multiplyByAdjacency(graph, x);

    // Quotient de Rayleigh xᵀAx : x est de norme 1.
    let eigenvalue = 0;
    for (let v = 0; v < n; v++) eigenvalue += x[v] * y[v];
    if (Math.abs(eigenvalue - previous) <= TOLERANCE * eigenvalue) return eigenvalue;
    previous = eigenvalue;

    let squaredNorm = 0;
    for (let v = 0; v < n; v++) {
      y[v] += x[v];
      squaredNorm += y[v] * y[v];
    }
    const norm = Math.sqrt(squaredNorm);
    for (let v = 0; v < n; v++) y[v] /= norm;
    x = y;
  }
  throw new Error(`λ₁ n'a pas convergé en ${MAX_ITERATIONS} itérations.`);
}
