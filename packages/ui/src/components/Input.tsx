import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type InputHTMLAttributes } from 'react';

import { cn } from '../lib/cn';

const inputVariants = cva(
  [
    'flex w-full rounded-md border bg-white text-base text-neutral-900',
    'placeholder:text-neutral-400',
    'transition-colors duration-micro',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
    'disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-400',
    'file:border-0 file:bg-transparent file:text-sm file:font-medium',
  ].join(' '),
  {
    variants: {
      size: {
        sm: 'h-8 px-3 text-sm',
        md: 'h-10 px-3 text-base',
        lg: 'h-12 px-4 text-lg',
      },
      state: {
        default: 'border-neutral-200',
        error: 'border-danger focus-visible:ring-focus',
        success: 'border-success',
      },
    },
    defaultVariants: {
      size: 'md',
      state: 'default',
    },
  },
);

type NativeInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'>;

export interface InputProps extends NativeInputProps, VariantProps<typeof inputVariants> {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, size, state, invalid, type, 'aria-invalid': ariaInvalid, ...props },
  ref,
) {
  const resolvedState = invalid ? 'error' : state;
  return (
    <input
      ref={ref}
      type={type ?? 'text'}
      aria-invalid={ariaInvalid ?? (invalid ? true : undefined)}
      className={cn(inputVariants({ size, state: resolvedState }), className)}
      {...props}
    />
  );
});

export { inputVariants };
