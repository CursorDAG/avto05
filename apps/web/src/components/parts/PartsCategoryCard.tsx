'use client';

// [track-W13] Тайл категории на витрине /parts.
import { cn } from '@avto05/ui';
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
import Link from 'next/link';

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
}

export function PartsCategoryCard({ slug, label, href, className }: PartsCategoryCardProps) {
  const leaf = slug.split('/').pop() ?? slug;
  const Icon = ICONS[leaf] ?? Box;
  return (
    <Link
      href={href}
      data-testid="parts-category-card"
      data-slug={slug}
      className={cn(
        'group flex flex-col items-start gap-3 rounded-lg border border-neutral-200 bg-white p-4 transition-all',
        'hover:-translate-y-0.5 hover:border-brand-red-500/40 hover:shadow-md',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2',
        className,
      )}
    >
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-info-50 text-info-700 ring-1 ring-info-200 transition-colors group-hover:bg-brand-red-500/10 group-hover:text-brand-red-600 group-hover:ring-brand-red-500/30">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="text-sm font-medium text-neutral-900">{label}</span>
    </Link>
  );
}
