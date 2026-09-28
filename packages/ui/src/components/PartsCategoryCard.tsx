// [track-W13] Презентационный тайл категории запчастей. i18n-обёртка живёт в
// apps/web/src/components/parts/PartsCategoryCard.tsx.
import {
  Battery,
  Box,
  Car,
  CircleDot,
  Cog,
  Disc3,
  Droplets,
  Filter,
  Flame,
  Hammer,
  Lightbulb,
  Sofa,
  Thermometer,
  Wind,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '../lib/cn';

const ICONS: Record<string, LucideIcon> = {
  engine: Cog,
  transmission: Wrench,
  suspension: Car,
  brakes: Disc3,
  body: Box,
  electrical: Battery,
  interior: Sofa,
  lighting: Lightbulb,
  exhaust: Wind,
  cooling: Thermometer,
  fuel: Droplets,
  'filters-fluids': Filter,
  'wheels-tires': CircleDot,
  accessories: Box,
  tools: Hammer,
  other: Flame,
};

export interface PartsCategoryCardProps {
  slug: string;
  label: string;
  href: string;
  className?: string;
  /** При работе вне Next — заменить на обычный <a>. */
  linkComponent?: (props: { href: string; children: ReactNode; className?: string }) => JSX.Element;
}

export function PartsCategoryCard({
  slug,
  label,
  href,
  className,
  linkComponent,
}: PartsCategoryCardProps) {
  const leaf = slug.split('/').pop() ?? slug;
  const Icon = ICONS[leaf] ?? Box;

  const content = (
    <>
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-info-50 text-info-700 ring-1 ring-info-200">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="text-sm font-medium text-neutral-900">{label}</span>
    </>
  );

  const cls = cn(
    'group flex flex-col items-start gap-3 rounded-lg border border-neutral-200 bg-white p-4 transition-all',
    'hover:-translate-y-0.5 hover:border-brand-red-500/40 hover:shadow-md',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
    className,
  );

  if (linkComponent) {
    const L = linkComponent;
    return (
      <L href={href} className={cls}>
        {content}
      </L>
    );
  }

  return (
    <a href={href} data-slug={slug} className={cls}>
      {content}
    </a>
  );
}
