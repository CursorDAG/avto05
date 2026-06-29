'use client';

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';

import { cn } from '../lib/cn';

export interface OtpInputProps {
  length?: number;
  value?: string;
  onChange?: (value: string) => void;
  onComplete?: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  ariaLabel?: string;
  className?: string;
}

export interface OtpInputHandle {
  focus: () => void;
  clear: () => void;
}

const DIGIT_REGEX = /\d/;

export const OtpInput = forwardRef<OtpInputHandle, OtpInputProps>(function OtpInput(
  {
    length = 6,
    value,
    onChange,
    onComplete,
    invalid,
    disabled,
    autoFocus,
    ariaLabel = 'Код подтверждения',
    className,
  },
  ref,
) {
  const [internal, setInternal] = useState<string[]>(() =>
    Array.from({ length }, (_, i) => value?.[i] ?? ''),
  );
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (value !== undefined) {
      setInternal(Array.from({ length }, (_, i) => value[i] ?? ''));
    }
  }, [value, length]);

  useImperativeHandle(ref, () => ({
    focus: () => inputs.current[0]?.focus(),
    clear: () => {
      const empty = Array.from({ length }, () => '');
      setInternal(empty);
      onChange?.('');
      inputs.current[0]?.focus();
    },
  }));

  useEffect(() => {
    if (autoFocus) inputs.current[0]?.focus();
  }, [autoFocus]);

  const setDigits = useCallback(
    (digits: string[]) => {
      setInternal(digits);
      const joined = digits.join('');
      onChange?.(joined);
      if (joined.length === length && digits.every((d) => d !== '')) {
        onComplete?.(joined);
      }
    },
    [length, onChange, onComplete],
  );

  const handleKeyDown = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = [...internal];
      if (next[i]) next[i] = '';
      else if (i > 0) {
        next[i - 1] = '';
        inputs.current[i - 1]?.focus();
      }
      setDigits(next);
    } else if (e.key === 'ArrowLeft' && i > 0) {
      inputs.current[i - 1]?.focus();
    } else if (e.key === 'ArrowRight' && i < length - 1) {
      inputs.current[i + 1]?.focus();
    }
  };

  const handleChange = (i: number) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const ch = e.target.value.slice(-1);
    if (ch && !DIGIT_REGEX.test(ch)) return;
    const next = [...internal];
    next[i] = ch;
    setDigits(next);
    if (ch && i < length - 1) inputs.current[i + 1]?.focus();
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!text) return;
    const next = Array.from({ length }, (_, i) => text[i] ?? '');
    setDigits(next);
    const focusIdx = Math.min(text.length, length - 1);
    inputs.current[focusIdx]?.focus();
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn('flex items-center justify-center gap-2', className)}
    >
      {internal.map((digit, i) => (
        <input
           
          key={i}
          ref={(el) => {
            inputs.current[i] = el;
          }}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          aria-label={`Цифра ${i + 1} из ${length}`}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          value={digit}
          onChange={handleChange(i)}
          onKeyDown={handleKeyDown(i)}
          onPaste={handlePaste}
          className={cn(
            'h-12 w-10 rounded-md border bg-white text-center text-xl font-semibold tabular-nums',
            'transition-colors duration-micro',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
            'disabled:bg-neutral-50 disabled:text-neutral-400',
            invalid ? 'border-danger' : 'border-neutral-200',
          )}
        />
      ))}
    </div>
  );
});
