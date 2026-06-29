import { forwardRef, type SVGAttributes } from 'react';


import logoFullUrl from '../../assets/logo/logo-full.svg';
import logoMarkUrl from '../../assets/logo/logo-mark.svg';
import logoMonoDarkUrl from '../../assets/logo/logo-mono-dark.svg';
import logoMonoLightUrl from '../../assets/logo/logo-mono-light.svg';
import { cn } from '../lib/cn';

export type LogoVariant = 'full' | 'mark' | 'mono-dark' | 'mono-light';

export interface LogoProps extends Omit<SVGAttributes<SVGSVGElement>, 'children' | 'viewBox'> {
  variant?: LogoVariant;
  /** Минимальная ширина полного варианта — 96px (см. DESIGN_SYSTEM.md). */
  width?: number | string;
  height?: number | string;
  title?: string;
}

const FULL_VIEWBOX = '0 0 256 64';
const MARK_VIEWBOX = '0 0 64 64';
const DEFAULT_TITLE = 'Avto05.ru';

export const Logo = forwardRef<SVGSVGElement, LogoProps>(function Logo(
  {
    variant = 'full',
    width,
    height,
    className,
    title = DEFAULT_TITLE,
    'aria-label': ariaLabel,
    ...props
  },
  ref,
) {
  const isMark = variant === 'mark';
  const viewBox = isMark ? MARK_VIEWBOX : FULL_VIEWBOX;

  const resolvedWidth = width ?? (isMark ? 40 : 160);
  const resolvedHeight =
    height ?? (typeof resolvedWidth === 'number' ? resolvedWidth * (isMark ? 1 : 0.25) : undefined);

  return (
    <svg
      ref={ref}
      role="img"
      aria-label={ariaLabel ?? title}
      viewBox={viewBox}
      width={resolvedWidth}
      height={resolvedHeight}
      className={cn('select-none', className)}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <title>{title}</title>
      {isMark ? <LogoMark variant="primary" /> : <LogoFull variant={variant} />}
    </svg>
  );
});

interface LogoFullProps {
  variant: Exclude<LogoVariant, 'mark'>;
}

function LogoFull({ variant }: LogoFullProps) {
  const palette = (() => {
    switch (variant) {
      case 'mono-dark':
        return { word: '#0F172A', badge: '#0F172A', num: '#FFFFFF', road: '#FFFFFF', tld: '#0F172A', highlight: 'transparent' };
      case 'mono-light':
        return { word: '#FFFFFF', badge: '#FFFFFF', num: '#0F172A', road: '#0F172A', tld: '#FFFFFF', highlight: 'transparent' };
      case 'full':
      default:
        return { word: '#0F172A', badge: '#E11D2B', num: '#FFFFFF', road: '#FFFFFF', tld: '#475569', highlight: '#FFFFFF' };
    }
  })();

  const fontFamily =
    'Inter, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';

  return (
    <>
      <text
        x={0}
        y={46}
        fontFamily={fontFamily}
        fontWeight={900}
        fontSize={44}
        fill={palette.word}
        style={{ letterSpacing: -2 }}
      >
        Avto
      </text>
      <rect x={108} y={12} width={80} height={44} rx={11} fill={palette.badge} />
      <rect x={111} y={15} width={74} height={14} rx={8} fill={palette.highlight} fillOpacity={0.1} />
      <text
        x={148}
        y={46}
        fontFamily={fontFamily}
        fontWeight={900}
        fontSize={34}
        fill={palette.num}
        textAnchor="middle"
      >
        05
      </text>
      <text
        x={194}
        y={46}
        fontFamily={fontFamily}
        fontWeight={700}
        fontSize={22}
        fill={palette.tld}
        style={{ letterSpacing: -0.3 }}
      >
        .ru
      </text>
    </>
  );
}

interface LogoMarkProps {
  variant: 'primary';
}

function LogoMark(_: LogoMarkProps) {
  const fontFamily =
    'Inter, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';

  return (
    <>
      <rect x={0} y={0} width={64} height={64} rx={14} fill="#E11D2B" />
      <rect x={3} y={3} width={58} height={22} rx={11} fill="#FFFFFF" fillOpacity={0.1} />
      <text
        x={32}
        y={48}
        fontFamily={fontFamily}
        fontWeight={900}
        fontSize={38}
        letterSpacing={-2.5}
        fill="#FFFFFF"
        textAnchor="middle"
      >
        05
      </text>
    </>
  );
}

export const logoFull = logoFullUrl;
export const logoMark = logoMarkUrl;
export const logoMonoDark = logoMonoDarkUrl;
export const logoMonoLight = logoMonoLightUrl;
