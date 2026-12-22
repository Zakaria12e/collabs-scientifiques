import type { MethodId } from '@/api/types';
import { term } from './latex';

/** La formule générale et deux phrases d'explication par méthode. */
export const formulas: Record<MethodId, { latex: string; explanation: [string, string] }> = {
  cn: {
    latex: `s(u,v)=\\left|${term('meet', `${term('left', '\\Gamma(u)')}\\cap${term('right', '\\Gamma(v)')}`)}\\right|`,
    explanation: [
      'On compte les collaborateurs que les deux auteurs ont en commun.',
      'Plus ils en partagent, plus ils ont d’occasions de se rencontrer.',
    ],
  },
  jaccard: {
    latex: `s(u,v)=\\frac{${term('numerator', '\\left|\\Gamma(u)\\cap\\Gamma(v)\\right|')}}{${term('denominator', '\\left|\\Gamma(u)\\cup\\Gamma(v)\\right|')}}`,
    explanation: [
      'On compare les voisins communs à tous les voisins des deux auteurs.',
      'Partager 2 voisins sur 3 compte donc plus que d’en partager 2 sur 100.',
    ],
  },
  aa: {
    latex: `s(u,v)=${term('sum', `\\sum_{${term('index', 'w\\,\\in\\,\\Gamma(u)\\cap\\Gamma(v)')}}${term('term', '\\frac{1}{\\ln k(w)}')}`)}`,
    explanation: [
      'Chaque voisin commun compte, mais un voisin très connecté compte moins.',
      'Le logarithme adoucit la pénalité : un voisin de 100 collaborateurs compte environ 7 fois moins qu’un voisin de 2.',
    ],
  },
  ra: {
    latex: `s(u,v)=${term('sum', `\\sum_{${term('index', 'w\\,\\in\\,\\Gamma(u)\\cap\\Gamma(v)')}}${term('term', '\\frac{1}{k(w)}')}`)}`,
    explanation: [
      'La même idée qu’Adamic-Adar, sans logarithme : chaque voisin commun partage son poids entre tous ses voisins.',
      'Un voisin commun de 100 collaborateurs compte donc 50 fois moins qu’un voisin de 2.',
    ],
  },
  pa: {
    latex: `s(u,v)=${term('product', `${term('left', 'k(u)')}\\cdot${term('right', 'k(v)')}`)}`,
    explanation: [
      'On multiplie les nombres de collaborateurs des deux auteurs.',
      'Leur position dans le graphe ne compte pas : deux auteurs très éloignés peuvent avoir un score élevé.',
    ],
  },
  katz: {
    latex: `s(u,v)=${term('sum', `\\sum_{\\ell=1}^{8}${term('beta', '\\beta^{\\,\\ell}')}\\,${term('count', '(A^{\\ell})_{uv}')}`)}`,
    explanation: [
      'On compte toutes les marches entre les deux auteurs, en acceptant de repasser par le même sommet.',
      'Chaque pas multiplie le poids par $\\beta$ : une marche longue compte très peu.',
    ],
  },
  ppr: {
    latex: `s(u,v)=${term('sum', `${term('left', '\\pi_u(v)')}+${term('right', '\\pi_v(u)')}`)}`,
    explanation: [
      'Un marcheur part de $u$ et suit des liens au hasard ; à chaque pas, il revient au départ avec une probabilité de 0,15.',
      'Le score additionne deux probabilités : le trouver en $v$ en partant de $u$, et en $u$ en partant de $v$.',
    ],
  },
};
