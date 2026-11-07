import { cn } from '@avto05/ui';

import { BRAND_ICON_PATHS } from './brand-icon-paths';

/**
 * Настоящие логотипы марок (нормализованные PNG 256×256, прозрачный фон).
 *
 * Источник — официальные файлы с Wikimedia Commons (свойство Wikidata P154
 * «logo image»), скачаны скриптом и приведены к одному размеру: обрезаны
 * прозрачные поля и вписаны в квадрат с полем 10%. Ничего не нарисовано
 * вручную — только реальные эмблемы.
 *
 * В состоянии покоя логотипы обесцвечены (grayscale) и приглушены, при
 * наведении — оригинальный цвет. Это выравнивает ряд: wordmark, эмблема и
 * гербовая марка в сером выглядят как один набор.
 */
const NORMALIZED = new Set([
  'audi', 'bmw', 'byd', 'changan', 'chery', 'exeed', 'fiat', 'ford', 'geely',
  'haval', 'honda', 'hyundai', 'infiniti', 'jeep', 'kia', 'lada', 'lamborghini',
  'lexus', 'lixiang', 'maserati', 'mazda', 'mercedes-benz', 'mitsubishi', 'nissan', 'omoda',
  'opel', 'peugeot', 'renault', 'skoda', 'suzuki', 'tesla', 'toyota',
  'volkswagen', 'volvo', 'zeekr',
]);

interface BrandLogoProps {
  slug: string;
  name: string;
  className?: string;
}

/**
 * Логотип марки. Три уровня:
 *  1) нормализованный PNG настоящей эмблемы — цвет только при hover;
 *  2) контур simple-icons (тоже официальный знак, но монохромный);
 *  3) если ничего нет — логотип не рисуем вообще, остаётся название марки.
 *     Придумывать эмблему нельзя: пользователь не должен видеть «кружок с буквой»
 *     вместо логотипа.
 */
export function BrandLogo({ slug, name, className }: BrandLogoProps) {
  const key = slug.toLowerCase();

  if (NORMALIZED.has(key)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/brand-logos/norm/${key}.png`}
        alt={name}
        width={96}
        height={96}
        loading="lazy"
        className={cn(
          'h-12 w-12 object-contain opacity-70 grayscale transition-all duration-200',
          'group-hover:opacity-100 group-hover:grayscale-0',
          className,
        )}
      />
    );
  }

  const iconPath = BRAND_ICON_PATHS[key];
  if (iconPath) {
    return (
      <svg
        viewBox="0 0 24 24"
        role="img"
        aria-label={name}
        fill="currentColor"
        className={cn('h-12 w-12 opacity-70 transition-opacity duration-200 group-hover:opacity-100', className)}
      >
        <path d={iconPath} />
      </svg>
    );
  }

  return null;
}
