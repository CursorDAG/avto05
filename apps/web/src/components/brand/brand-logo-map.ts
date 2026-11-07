/**
 * Соответствие slug марки файлу нормализованного логотипа.
 *
 * Часть китайских марок пришла в каталог из AutoHome под разными именами
 * («Li Auto» = 理想 = Li Xiang), поэтому для них явные алиасы: ссылка ведёт на
 * реальную марку каталога, а логотип берётся из уже нормализованного файла.
 */
export const BRAND_LOGO_ALIASES: Record<string, string> = {
  'li-auto': 'lixiang',
  li: 'lixiang',
  'li-xiang': 'lixiang',
  lixiang: 'lixiang',
};

/** Нормализованные PNG 256×256 в apps/web/public/brand-logos/norm/. */
export const NORMALIZED_BRAND_KEYS = new Set([
  'audi', 'bmw', 'byd', 'changan', 'chery', 'exeed', 'fiat', 'ford', 'geely',
  'haval', 'honda', 'hyundai', 'infiniti', 'jeep', 'kia', 'lada', 'lamborghini',
  'lexus', 'lixiang', 'maserati', 'mazda', 'mercedes-benz', 'mitsubishi', 'nissan', 'omoda',
  'opel', 'peugeot', 'renault', 'skoda', 'suzuki', 'tesla', 'toyota',
  'volkswagen', 'volvo', 'zeekr',
]);

/** Ключ файла логотипа с учётом алиасов марок. */
export function brandLogoKey(slug: string): string {
  const key = slug.trim().toLowerCase();
  return BRAND_LOGO_ALIASES[key] ?? key;
}

/** Есть ли у марки готовый PNG-логотип (иначе ячейка осталась бы пустой). */
export function hasNormalizedLogo(slug: string): boolean {
  return NORMALIZED_BRAND_KEYS.has(brandLogoKey(slug));
}
