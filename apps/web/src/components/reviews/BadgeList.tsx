import type { SellerBadgeDto } from '@avto05/types';

interface Props {
  badges: SellerBadgeDto[];
}

const palette: Record<string, { bg: string; fg: string }> = {
  VERIFIED: { bg: 'bg-emerald-50', fg: 'text-emerald-700' },
  DEALER: { bg: 'bg-indigo-50', fg: 'text-indigo-700' },
  TENURE: { bg: 'bg-slate-100', fg: 'text-slate-700' },
};

export function BadgeList({ badges }: Props) {
  if (badges.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Бейджи продавца">
      {badges.map((b) => {
        const c = palette[b.kind] ?? palette.TENURE!;
        return (
          <li
            key={b.kind}
            className={`${c.bg} ${c.fg} rounded-full px-3 py-1 text-xs font-medium`}
            title={b.detail ?? undefined}
          >
            {b.label}
          </li>
        );
      })}
    </ul>
  );
}
