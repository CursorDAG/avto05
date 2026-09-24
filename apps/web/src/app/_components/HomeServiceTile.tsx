import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';

interface HomeServiceTileProps {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
}

export function HomeServiceTile({ href, label, description, icon: Icon }: HomeServiceTileProps) {
  return (
    <Link
      href={href}
      className="group flex min-h-24 items-center gap-3 rounded-md border border-neutral-200 bg-white px-4 py-3 transition-colors hover:border-brand-red-200 hover:bg-brand-red-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-neutral-100 text-neutral-700 transition-colors group-hover:bg-brand-red-50 group-hover:text-brand-red-600">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-neutral-900">{label}</span>
        <span className="mt-0.5 block text-xs leading-4 text-neutral-500">{description}</span>
      </span>
    </Link>
  );
}
