import type { BodyType } from '@avto05/types';
import {
  IconCar,
  IconCar4wd,
  IconCarSuv,
  IconCaravan,
} from '@tabler/icons-react';
import type { SVGProps } from 'react';

interface BodyTypeIconProps {
  type: BodyType;
  size?: number;
  className?: string;
  'aria-label'?: string;
}

const baseSvgProps: SVGProps<SVGSVGElement> = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

function HatchbackPath(): JSX.Element {
  return (
    <>
      <path d="M3 16h18" />
      <path d="M5 16v-3l3-5h7l4 4v4" />
      <path d="M8 8l-1 5h12" />
      <circle cx="7.5" cy="17.5" r="1.6" />
      <circle cx="16.5" cy="17.5" r="1.6" />
    </>
  );
}

function WagonPath(): JSX.Element {
  return (
    <>
      <path d="M2.5 16h19" />
      <path d="M3.5 16v-3l2.5-5h13l2.5 4v4" />
      <path d="M6 8l-2 5h16" />
      <circle cx="7" cy="17.5" r="1.6" />
      <circle cx="17" cy="17.5" r="1.6" />
    </>
  );
}

function CoupePath(): JSX.Element {
  return (
    <>
      <path d="M3 16h18" />
      <path d="M4 16v-3l4-4c1.5-1 3-1 5-1l4 1 4 3v4" />
      <path d="M9 8l-1 5h12" />
      <circle cx="7.5" cy="17.5" r="1.6" />
      <circle cx="16.5" cy="17.5" r="1.6" />
    </>
  );
}

function SedanPath(): JSX.Element {
  return (
    <>
      <path d="M2 16h20" />
      <path d="M3 16v-3l3-1 3-3h6l3 3 3 1v3" />
      <path d="M9 9l-3 3h12l-3-3" />
      <circle cx="7" cy="17.5" r="1.6" />
      <circle cx="17" cy="17.5" r="1.6" />
    </>
  );
}

function LiftbackPath(): JSX.Element {
  return (
    <>
      <path d="M3 16h18" />
      <path d="M4 16v-3l3-1 3-4h6l4 4 1 1v3" />
      <path d="M10 8l-3 4h13" />
      <circle cx="7.5" cy="17.5" r="1.6" />
      <circle cx="16.5" cy="17.5" r="1.6" />
    </>
  );
}

function PickupPath(): JSX.Element {
  return (
    <>
      <path d="M2 16h20" />
      <path d="M3 16v-3l2-3h7v3h10v3" />
      <path d="M5 10l1 3h6" />
      <path d="M12 10v6" />
      <circle cx="7" cy="17.5" r="1.6" />
      <circle cx="17" cy="17.5" r="1.6" />
    </>
  );
}

function CabrioPath(): JSX.Element {
  return (
    <>
      <path d="M2 16h20" />
      <path d="M3 16v-3l3-1 4-2h6l3 3 3 0v3" />
      <path d="M6 10c2-2 4-2 6-2" strokeDasharray="2 2" />
      <path d="M12 8c2 0 4 0 6 2" strokeDasharray="2 2" />
      <circle cx="7" cy="17.5" r="1.6" />
      <circle cx="17" cy="17.5" r="1.6" />
    </>
  );
}

function LimoPath(): JSX.Element {
  return (
    <>
      <path d="M1 16h22" />
      <path d="M2 16v-3l3-1 2-3h12l3 3 2 1v3" />
      <path d="M7 9l-2 3h16l-2-3" />
      <path d="M11 9v3M15 9v3" />
      <circle cx="6" cy="17.5" r="1.6" />
      <circle cx="12" cy="17.5" r="1.6" />
      <circle cx="18" cy="17.5" r="1.6" />
    </>
  );
}

const HAND_DRAWN: Partial<Record<BodyType, () => JSX.Element>> = {
  SEDAN: SedanPath,
  HATCHBACK: HatchbackPath,
  WAGON: WagonPath,
  COUPE: CoupePath,
  LIFTBACK: LiftbackPath,
  PICKUP: PickupPath,
  CABRIO: CabrioPath,
  LIMO: LimoPath,
};

export function BodyTypeIcon({
  type,
  size = 24,
  className,
  'aria-label': ariaLabel,
}: BodyTypeIconProps): JSX.Element {
  const a11y = ariaLabel
    ? { 'aria-label': ariaLabel, role: 'img' as const }
    : { 'aria-hidden': true };

  if (type === 'SUV') {
    return <IconCarSuv size={size} className={className} {...a11y} />;
  }
  if (type === 'CROSSOVER') {
    return <IconCar4wd size={size} className={className} {...a11y} />;
  }
  if (type === 'MINIVAN') {
    return <IconCaravan size={size} className={className} {...a11y} />;
  }

  const PathFn = HAND_DRAWN[type];
  if (PathFn) {
    return (
      <svg width={size} height={size} className={className} {...baseSvgProps} {...a11y}>
        <PathFn />
      </svg>
    );
  }

  return <IconCar size={size} className={className} {...a11y} />;
}
