import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type HTMLAttributes } from 'react';

import { cn } from '../lib/cn';

const badgeVariants = cva(
  [
    'inline-flex items-center gap-1 rounded-sm px-2 py-1',
    'text-xs font-medium leading-none whitespace-nowrap',
    'transition-colors duration-micro',
  ].join(' '),
  {
    variants: {
      variant: {
        top: 'bg-gradient-to-r from-danger-50 to-danger-100 text-danger-800 border border-danger-200',
        premium: 'bg-silver-gradient text-brand-black-900 border border-brand-silver-300',
        verified: 'bg-success/10 text-success border border-success/30',
        new: 'bg-gradient-to-r from-success-50 to-theme-green-100 text-success-800 border border-success-200',
        dealer: 'bg-brand-black-900 text-white',
        neutral: 'bg-neutral-100 text-neutral-700 border border-neutral-200',
      },
      size: {
        sm: 'text-xs px-2 py-0',
        md: 'text-xs px-2 py-1',
        lg: 'text-sm px-3 py-1',
      },
    },
    defaultVariants: {
      variant: 'neutral',
      size: 'md',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge(
  { className, variant, size, role, ...props },
  ref,
) {
  return (
    <span
      ref={ref}
      role={role ?? 'status'}
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  );
});

export { badgeVariants };
