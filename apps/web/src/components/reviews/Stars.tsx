import type { CSSProperties } from 'react';

interface Props {
  value: number;
  max?: number;
  size?: number;
  ariaLabel?: string;
}

export function Stars({ value, max = 5, size = 16, ariaLabel }: Props) {
  const clamped = Math.max(0, Math.min(max, value));
  const fillPct = (clamped / max) * 100;
  const style: CSSProperties = {
    fontSize: size,
    lineHeight: 1,
    letterSpacing: '0.05em',
    background: `linear-gradient(90deg, #f59e0b 0 ${fillPct}%, #e5e7eb ${fillPct}% 100%)`,
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    backgroundClip: 'text',
  };
  return (
    <span
      role="img"
      aria-label={ariaLabel ?? `${clamped.toFixed(1)} из ${max}`}
      style={style}
    >
      {'★'.repeat(max)}
    </span>
  );
}
