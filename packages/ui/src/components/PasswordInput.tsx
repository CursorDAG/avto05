'use client';

import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState, type InputHTMLAttributes } from 'react';

import { cn } from '../lib/cn';

import { Input, type InputProps } from './Input';

type Native = Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'>;
export interface PasswordInputProps extends Native, Pick<InputProps, 'size' | 'state' | 'invalid'> {
  toggleAriaLabel?: { show: string; hide: string };
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput({ className, toggleAriaLabel, ...rest }, ref) {
    const [visible, setVisible] = useState(false);
    const labels = toggleAriaLabel ?? { show: 'Показать пароль', hide: 'Скрыть пароль' };
    return (
      <div className={cn('relative', className)}>
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          className="pr-10"
          {...rest}
        />
        <button
          type="button"
          aria-label={visible ? labels.hide : labels.show}
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-neutral-500 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          tabIndex={-1}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    );
  },
);
