/** Объём двигателя в русском формате: 2.5 → «2,5». */
export function formatVolume(volume: number): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(volume);
}

/** Компактная строка «2,5 л · 181 л.с.» для карточек объявлений. */
export function formatEngine(
  volume: number | null | undefined,
  power: number | null | undefined,
): string | null {
  const parts: string[] = [];
  if (typeof volume === 'number' && Number.isFinite(volume) && volume > 0) {
    parts.push(`${formatVolume(volume)} л`);
  }
  if (typeof power === 'number' && Number.isFinite(power) && power > 0) {
    parts.push(`${new Intl.NumberFormat('ru-RU').format(power)} л.с.`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}
