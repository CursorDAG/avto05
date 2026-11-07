'use client';

import { cn } from '@avto05/ui';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { useThemedClasses } from '@/components/theme/ThemedSection';

interface ThemedSectionLinkProps {
  href: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Ссылка "Все марки / Все города / Все категории" с адаптацией под темы
 */
export function ThemedSectionLink({ href, children, className }: ThemedSectionLinkProps) {
  const { theme } = useThemedClasses();

  const linkClasses = theme === 'mountains'
    ? 'text-theme-blue-600 hover:text-theme-blue-700'
    : 'text-brand-red-600 hover:text-brand-red-700';

  return (
    <Link
      href={href}
      className={cn(
        'group inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold transition-colors',
        linkClasses,
        className,
      )}
    >
      {children}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}
