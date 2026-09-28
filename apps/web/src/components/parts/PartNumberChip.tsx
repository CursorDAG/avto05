'use client';

// [track-W13] Артикул запчасти с copy-to-clipboard.
import { cn } from '@avto05/ui';
import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

export interface PartNumberChipProps {
  value: string;
  className?: string;
}

export function PartNumberChip({ value, className }: PartNumberChipProps) {
  const t = useTranslations('parts.detail');
  const [copied, setCopied] = useState(false);

  async function handleCopy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore — браузер без clipboard API
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 font-mono text-sm text-neutral-900',
        'transition-colors hover:border-brand-red-500/40 hover:bg-brand-red-500/5',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
        className,
      )}
      aria-label={copied ? t('partNumberCopied') : t('partNumberCopy')}
      data-testid="part-number-chip"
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
