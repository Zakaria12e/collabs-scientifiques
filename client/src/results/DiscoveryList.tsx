import { formatMeasure } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DiscoveryText } from './discoveries';

interface DiscoveryListProps {
  discoveries: DiscoveryText[];
  selected: string | null;
  onSelect: (key: string | null) => void;
}

/** Une simple liste : cliquer sur une découverte allume ses lignes dans le graphique. */
export function DiscoveryList({ discoveries, selected, onSelect }: DiscoveryListProps) {
  return (
    <ul className="flex h-full flex-col">
      {discoveries.map(({ key, figure, unit, sentence }) => {
        const isSelected = key === selected;
        return (
          <li key={key} className="flex flex-1 border-line not-first:border-t">
            <button
              type="button"
              aria-pressed={isSelected}
              className={cn(
                'flex w-full flex-col justify-center border-l-2 px-6 py-3 text-left hover:border-muted',
                isSelected ? 'border-ink bg-line' : 'border-transparent',
              )}
              onClick={() => onSelect(isSelected ? null : key)}
            >
              <span className="text-title font-medium">
                {typeof figure === 'string' ? figure : formatMeasure(figure.value)}
                <span className="text-note font-normal text-muted">
                  {typeof figure !== 'string' && ` ± ${formatMeasure(figure.margin)}`} {unit}
                </span>
              </span>
              <span className="mt-1">{sentence}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
