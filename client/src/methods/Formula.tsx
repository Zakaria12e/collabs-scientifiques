import katex from 'katex';
import 'katex/dist/katex.min.css';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { cn } from '@/lib/utils';

interface FormulaProps {
  latex: string;
  /** Les termes à éclairer. Sans cette liste, toute la formule est blanche. */
  lit?: readonly string[];
  className?: string;
}

const render = (latex: string, displayMode: boolean) =>
  katex.renderToString(latex, {
    displayMode,
    throwOnError: false,
    // Seule extension permise : nommer des morceaux de la formule.
    trust: ({ command }) => command === '\\htmlClass',
    strict: false,
  });

/** Une formule composée par KaTeX, en local. Le texte ne vient jamais de l'utilisateur. */
export function Formula({ latex, lit, className }: FormulaProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const html = useMemo(() => render(latex, true), [latex]);

  useLayoutEffect(() => {
    for (const element of ref.current!.querySelectorAll('.term')) {
      const isLit = lit?.some((name) => element.classList.contains(`term-${name}`)) ?? false;
      element.toggleAttribute('data-lit', isLit);
    }
  }, [html, lit]);

  return (
    <span
      ref={ref}
      className={cn('formula block', lit && 'formula-lit', className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/**
 * Une phrase avec des symboles entre dollars, comme « $\\beta$ règle le poids ».
 * Geist n'a pas de lettres grecques : c'est KaTeX qui les dessine.
 */
export function MathText({ children }: { children: string }) {
  return children.split('$').map((part, i) =>
    i % 2 === 0 ? part : <span key={i} className="formula" dangerouslySetInnerHTML={{ __html: render(part, false) }} />,
  );
}
