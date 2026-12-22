/** Petits outils pour écrire les nombres et les ensembles en LaTeX, à la française. */

/** `0{,}6667` : sans accolades, LaTeX mettrait une espace après la virgule. */
export const decimal = (value: number, digits = 4) => value.toFixed(digits).replace('.', '{,}');

/** Un entier reste un entier. */
export const number = (value: number) => (Number.isInteger(value) ? String(value) : decimal(value));

export const set = (ids: readonly number[]) => (ids.length === 0 ? '\\varnothing' : `\\{${ids.join(',\\, ')}\\}`);

/** Marque un morceau de formule, pour pouvoir l'éclairer. */
export const term = (name: string, latex: string) => `\\htmlClass{term term-${name}}{${latex}}`;
