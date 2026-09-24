'use client';

// [track-W13] Двухуровневый picker категорий parts/* (родитель → ребёнок).
import type { CategoryNodeDto } from '@avto05/types';
import { cn } from '@avto05/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

export interface PartsCategoryPickerProps {
  partsRoot: CategoryNodeDto | null;
  loading?: boolean;
  value?: string;
  onChange: (slug: string) => void;
  invalid?: boolean;
}

const selectClass = cn(
  'flex h-10 w-full rounded-md border bg-white px-3 text-base text-neutral-900',
  'transition-colors duration-micro',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
  'disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-400',
);

function findBySlug(nodes: CategoryNodeDto[], slug: string): CategoryNodeDto | null {
  for (const n of nodes) {
    if (n.slug === slug) return n;
    const inner = findBySlug(n.children, slug);
    if (inner) return inner;
  }
  return null;
}

function findParent(nodes: CategoryNodeDto[], slug: string): CategoryNodeDto | null {
  for (const n of nodes) {
    if (n.children.some((c) => c.slug === slug)) return n;
    const inner = findParent(n.children, slug);
    if (inner) return inner;
  }
  return null;
}

export function PartsCategoryPicker({
  partsRoot,
  loading,
  value,
  onChange,
  invalid,
}: PartsCategoryPickerProps) {
  const t = useTranslations('parts.form.category');

  const initialFirst = useMemo(() => {
    if (!value || !partsRoot) return '';
    const node = findBySlug(partsRoot.children, value);
    if (!node) return '';
    if (node.children.length > 0) return node.slug;
    const parent = findParent(partsRoot.children, value);
    return parent ? parent.slug : '';
  }, [value, partsRoot]);

  const [firstSlug, setFirstSlug] = useState<string>(initialFirst);

  useEffect(() => {
    if (initialFirst && initialFirst !== firstSlug) setFirstSlug(initialFirst);
  }, [initialFirst, firstSlug]);

  const firstLevel = partsRoot?.children ?? [];
  const firstNode = firstSlug ? firstLevel.find((c) => c.slug === firstSlug) ?? null : null;
  const secondLevel = firstNode?.children ?? [];

  if (loading) {
    return (
      <p className="text-sm text-neutral-500" role="status">
        {t('loading')}
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-700">{t('title')}</span>
        <select
          className={cn(selectClass, invalid ? 'border-danger' : 'border-neutral-200')}
          value={firstSlug}
          onChange={(e) => {
            const next = e.target.value;
            setFirstSlug(next);
            const node = firstLevel.find((c) => c.slug === next);
            if (node && node.children.length === 0) {
              onChange(next);
            } else {
              onChange('');
            }
          }}
          data-testid="parts-category-root"
        >
          <option value="">{t('placeholderRoot')}</option>
          {firstLevel.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      {secondLevel.length > 0 ? (
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-neutral-700">{t('placeholderChild')}</span>
          <select
            className={cn(selectClass, invalid ? 'border-danger' : 'border-neutral-200')}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            data-testid="parts-category-child"
          >
            <option value="">{t('placeholderChild')}</option>
            {secondLevel.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="hidden sm:block" />
      )}
    </div>
  );
}
