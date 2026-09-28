// [track-W13] Презентационный шильдик артикула с copy-to-clipboard.
// i18n-обёртка живёт в apps/web/src/components/parts/PartNumberChip.tsx.
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

import { cn } from '../lib/cn';

export interface PartNumberChipProps {
  value: string;
  copyLabel?: string;
  copiedLabel?: string;
  className?: string;
}

export function PartNumberChip({
  value,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  className,
}: PartNumberChipProps) {
  const [copied, setCopied] = useState(false);

  async function handle(): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* noop */
    }
  }

  return (
    <button
      type="button"
      onClick={handle}
      data-testid="part-number-chip"
      aria-label={copied ? copiedLabel : copyLabel}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 font-mono text-sm text-neutral-900',
        'transition-colors hover:border-brand-red-500/40 hover:bg-brand-red-500/5',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
        className,
      )}
    >
      <span>{value}</span>
      {copied ? (
        <Check className="h-4 w-4 text-success-600" aria-hidden />
      ) : (
        <Copy className="h-4 w-4 text-neutral-500" aria-hidden />
      )}
    </button>
  );
}
