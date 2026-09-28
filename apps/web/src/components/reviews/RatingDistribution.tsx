interface Props {
  distribution: Record<string, number>;
  total: number;
}

const STARS = [5, 4, 3, 2, 1] as const;

export function RatingDistribution({ distribution, total }: Props) {
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Распределение оценок">
      {STARS.map((star) => {
        const count = distribution[String(star)] ?? 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return (
          <li key={star} className="flex items-center gap-2 text-sm">
            <span className="w-8 shrink-0 tnum text-neutral-700">{star}★</span>
            <div
              className="relative h-2 flex-1 overflow-hidden rounded-full bg-neutral-100"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-warning transition-[width]"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="w-20 shrink-0 text-right text-xs tnum text-neutral-500">
              {count} ({pct}%)
            </span>
          </li>
        );
      })}
    </ul>
  );
}
