'use client';

import { SearchSuggest } from '@/components/search/SearchSuggest';

interface SearchBarProps {
  className?: string;
  initialQuery?: string;
}

/**
 * Поиск в шапке. Вся логика (подсказки, транслит, клавиатура) — в SearchSuggest,
 * чтобы шапка и главная вели себя одинаково.
 */
export function SearchBar({ className, initialQuery = '' }: SearchBarProps) {
  return <SearchSuggest className={className} initialQuery={initialQuery} />;
}
