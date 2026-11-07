import type { SVGProps } from 'react';

type CategoryIconProps = SVGProps<SVGSVGElement>;

/**
 * Иконки категорий в одном стиле: 24×24, линия 1.7, скругления. Авто-мотивы:
 * стопка объявлений, новая машина с искрой, спидометр (пробег) и колесо.
 */
function IconBase({ children, ...props }: CategoryIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  );
}

/** Все объявления — стопка карточек. */
export function AllListingsIcon(props: CategoryIconProps) {
  return (
    <IconBase {...props}>
      <rect x="6.5" y="3.6" width="13" height="9" rx="2" />
      <rect x="3.8" y="8.6" width="14" height="10" rx="2" />
      <path d="M7.2 12.4h4.6M7.2 15.4h7" />
    </IconBase>
  );
}

/** Новые авто — машина с искрой. */
export function NewCarIcon(props: CategoryIconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 13.2l1.9-4.6a3 3 0 0 1 2.8-1.9h6.6a3 3 0 0 1 2.8 1.9l1.9 4.6" />
      <rect x="2.6" y="12.4" width="18.8" height="5.8" rx="2.9" />
      <circle cx="7.2" cy="18.2" r="1.8" />
      <circle cx="16.8" cy="18.2" r="1.8" />
      <path d="M12 7.1v5.3" />
      <path d="M3.5 1.4l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z" />
    </IconBase>
  );
}

/** С пробегом — спидометр. */
export function MileageIcon(props: CategoryIconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 16.5a8 8 0 0 1 16 0" />
      <path d="M12 16.5l3.4-4.6" />
      <circle cx="12" cy="16.5" r="1.2" />
      <path d="M6.6 11.4l.8 1M12 8.5v1.3M17.4 11.4l-.8 1" />
    </IconBase>
  );
}

/** Запчасти — колесо. */
export function PartsIcon(props: CategoryIconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8.4" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M12 9.4V3.6M14.5 11.2L20 9.4M13.5 14.1L16.9 18.8M10.5 14.1L7.1 18.8M9.5 11.2L4 9.4" />
    </IconBase>
  );
}

const SLUG_ICONS = {
  'cars-new': NewCarIcon,
  'cars-used': MileageIcon,
  parts: PartsIcon,
} as const;

export function categoryIconFor(slug: string) {
  return SLUG_ICONS[slug as keyof typeof SLUG_ICONS] ?? AllListingsIcon;
}
