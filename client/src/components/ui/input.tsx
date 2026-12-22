import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'h-10 w-full min-w-0 rounded-md border border-line bg-ground px-3 text-body text-ink placeholder:text-muted hover:border-muted',
        className,
      )}
      {...props}
    />
  );
}
