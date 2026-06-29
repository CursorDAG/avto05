'use client';

import { cn } from '@avto05/ui';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';


interface SearchBarProps {
  className?: string;
  initialQuery?: string;
}

export function SearchBar({ className, initialQuery = '' }: SearchBarProps) {
  const t = useTranslations('header.search');
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = value.trim();
    const params = new URLSearchParams();
    if (trimmed) params.set('q', trimmed);
    router.push(`/search${params.size ? `?${params.toString()}` : ''}`);
  };

  return (
    <form
      role="search"
      onSubmit={onSubmit}
      className={cn(
        'flex h-10 w-full items-center gap-2 rounded-md border border-neutral-200 bg-white px-3',
        'focus-within:ring-2 focus-within:ring-focus focus-within:ring-offset-1',
        className,
      )}
    >
      <Search aria-hidden className="h-4 w-4 shrink-0 text-neutral-500" />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t('placeholder')}
        aria-label={t('placeholder')}
        className="h-full w-full bg-transparent text-sm outline-none placeholder:text-neutral-400"
      />
    </form>
  );
}
