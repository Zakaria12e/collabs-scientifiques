import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** Sans cette précision, `text-note` serait pris pour une couleur et effacé par `text-muted`. */
const merge = extendTailwindMerge({
  extend: { classGroups: { 'font-size': [{ text: ['note', 'body', 'lead', 'title'] }] } },
});

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
