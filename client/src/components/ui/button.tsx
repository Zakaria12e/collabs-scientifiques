import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-md text-body font-medium whitespace-nowrap disabled:text-muted disabled:cursor-not-allowed',
  {
    variants: {
      variant: {
        solid: 'bg-ink text-ground hover:bg-muted disabled:bg-line',
        outline: 'border border-line text-ink hover:border-ink disabled:hover:border-line',
      },
      size: { default: 'h-10 px-4' },
    },
    defaultVariants: { variant: 'outline', size: 'default' },
  },
);

export function Button({
  className,
  variant,
  size,
  type = 'button',
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
