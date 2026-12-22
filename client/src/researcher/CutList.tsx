import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * Une liste qui montre qu'elle continue : si elle déborde, la dernière ligne
 * visible est coupée en son milieu, au ras d'une bordure.
 */
export function CutList({ children }: { children: ReactNode }) {
  const outerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const fit = () => {
    const outer = outerRef.current!;
    const list = listRef.current!;
    list.style.height = '';
    const isCut = list.scrollHeight > outer.clientHeight + 1;
    list.toggleAttribute('data-cut', isCut);
    if (!isCut) return;
    // On coupe au milieu d'une ligne de texte : une rangée peut en compter une ou deux.
    const middles = [...list.querySelectorAll<HTMLElement>('[data-row]')].flatMap(({ offsetTop, offsetHeight }) =>
      (offsetHeight > 40 ? [0.28, 0.72] : [0.5]).map((part) => offsetTop + offsetHeight * part),
    );
    const height = Math.max(...middles.filter((middle) => middle <= outer.clientHeight));
    if (Number.isFinite(height)) list.style.height = `${height}px`;
  };

  // Le contenu change à chaque rendu ; la place disponible, avec la fenêtre.
  useLayoutEffect(fit);
  useEffect(() => {
    const observer = new ResizeObserver(fit);
    observer.observe(outerRef.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={outerRef} className="min-h-0 flex-1">
      <div
        ref={listRef}
        className="relative max-h-full overflow-y-auto px-6 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin] data-cut:border-b data-cut:border-line"
      >
        {children}
      </div>
    </div>
  );
}
