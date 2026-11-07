// Логотипы берутся из мастер-файлов design/brand (см. design/brand/README.md):
// полный знак — горизонтальный логотип, WebP 560×172 (~28 КБ вместо PNG 191 КБ);
// mark — растровая иконка приложения из того же пакета (SVG-знак «05» больше не
// используется — у бренда другой знак); монохромные варианты — белый и тёмный.
import logoHorizontalUrl from '../../assets/logo/logo-horizontal.webp';
import logoMarkUrl from '../../assets/logo/logo-mark.png';
import logoMonoDarkUrl from '../../assets/logo/logo-mono-dark.png';
import logoMonoLightUrl from '../../assets/logo/logo-mono-light.png';
import { cn } from '../lib/cn';

export type LogoVariant = 'full' | 'mark' | 'mono-dark' | 'mono-light';

export interface LogoProps {
  variant?: LogoVariant;
  /** Минимальная ширина полного варианта — 96px (см. DESIGN_SYSTEM.md). */
  width?: number | string;
  height?: number | string;
  className?: string;
  title?: string;
  /** Для LCP-зон (шапка, экран входа): отключает ленивую загрузку. */
  priority?: boolean;
}

// Пропорции мастер-файлов: полный 1124×345, монохром 1045×320.
const LOGO_RATIO = 345 / 1124;
const MONO_RATIO = 320 / 1045;

// В Next-приложениях импорт изображения типизирован как StaticImageData, внутри
// пакета — как string. Приводим к URL, чтобы компонент собирался в обоих контекстах.
type AssetModule = string | { src: string };

function assetUrl(mod: AssetModule): string {
  return typeof mod === 'string' ? mod : mod.src;
}

const LOGO_SRC = assetUrl(logoHorizontalUrl);
const MARK_SRC = assetUrl(logoMarkUrl);
const MONO_DARK_SRC = assetUrl(logoMonoDarkUrl);
const MONO_LIGHT_SRC = assetUrl(logoMonoLightUrl);

const DEFAULT_TITLE = 'Avto05.ru';

/**
 * Логотип Avto05.ru: горизонтальный знак (горы + AVTO05), иконка-марка и
 * монохромные версии для тёмных и бренд-синих поверхностей.
 */
export function Logo({
  variant = 'full',
  width,
  height,
  className,
  title = DEFAULT_TITLE,
  priority = false,
}: LogoProps) {
  const loading = priority ? 'eager' : 'lazy';

  if (variant === 'mark') {
    const size = typeof width === 'number' ? width : 40;
    return (
      <img
        src={MARK_SRC}
        alt={title}
        width={size}
        height={typeof height === 'number' ? height : size}
        loading={loading}
        draggable={false}
        className={cn('select-none', className)}
        style={{ width: size, height: typeof height === 'number' ? height : size }}
      />
    );
  }

  const src =
    variant === 'mono-dark' ? MONO_DARK_SRC : variant === 'mono-light' ? MONO_LIGHT_SRC : LOGO_SRC;
  const ratio = variant === 'full' ? LOGO_RATIO : MONO_RATIO;

  const resolvedWidth = width ?? 160;
  const numericWidth = typeof resolvedWidth === 'number' ? resolvedWidth : undefined;
  const numericHeight =
    typeof height === 'number'
      ? height
      : numericWidth
        ? Math.round(numericWidth * ratio)
        : undefined;

  return (
    <img
      src={src}
      alt={title}
      width={numericWidth}
      height={numericHeight}
      loading={loading}
      // Логотип — не контент для поиска картинок.
      draggable={false}
      className={cn('select-none', className)}
      style={{ width: resolvedWidth, height: 'auto' }}
    />
  );
}

export const logoFull = LOGO_SRC;
export const logoMark = MARK_SRC;
export const logoMonoDark = MONO_DARK_SRC;
export const logoMonoLight = MONO_LIGHT_SRC;
