import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes } from 'react';

import { cn } from '../lib/cn';

const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md',
    'font-medium transition-all duration-200 ease-out-quart',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
    'disabled:pointer-events-none disabled:opacity-50',
    'select-none',
  ].join(' '),
  {
    variants: {
      variant: {
        // Цвет кнопки задаёт градиент: twMerge съедает отдельный bg-класс,
        // поэтому в классической палитре градиент = плоский красный.
        primary:
          'btn-shine bg-brand-gradient text-white hover:-translate-y-0.5 hover:bg-brand-gradient-hover hover:brightness-105 active:translate-y-0 active:brightness-95 shadow-xs hover:shadow-red',
        lime:
          'btn-shine gradient-animated bg-accent-lime font-semibold text-theme-green-900 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:brightness-95 shadow-xs hover:shadow-md',
        secondary:
          'bg-neutral-100 text-neutral-900 hover:bg-neutral-200 active:bg-neutral-300 border border-neutral-200',
        ghost: 'bg-transparent text-neutral-900 hover:bg-neutral-100 active:bg-neutral-200',
        danger:
          'bg-danger text-white hover:bg-danger-700 active:bg-danger-900 shadow-xs',
        silver:
          'bg-silver-gradient text-brand-black-900 hover:brightness-105 active:brightness-95 shadow-sm border border-brand-silver-200',
      },
      size: {
        sm: 'h-8 px-3 text-sm',
        md: 'h-10 px-4 text-base',
        lg: 'h-12 px-6 text-lg',
      },
      fullWidth: {
        true: 'w-full',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
      fullWidth: false,
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, fullWidth, asChild = false, type, ...props },
  ref,
) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      ref={ref}
      type={asChild ? undefined : (type ?? 'button')}
      className={cn(buttonVariants({ variant, size, fullWidth }), className)}
      {...props}
    />
  );
});

export { buttonVariants };
