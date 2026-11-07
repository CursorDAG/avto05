export interface CategoryVisual {
  /** Фон/бордер чипа на десктопе. */
  chip: string;
  /** Цвет иконки на светлом чипе. */
  icon: string;
  /** Пастельный фон круглой иконки на мобильном. */
  iconBg: string;
  /** Цвет счётчика. */
  count: string;
}

/**
 * Цветовые акценты категорий: алый/розовый — новые, изумрудный — с пробегом,
 * светло-голубой — запчасти. Цвета мягкие, с небольшим градиентом, чтобы не
 * спорить с синим брендом.
 */
export const CATEGORY_VISUALS: Record<string, CategoryVisual> = {
  'cars-new': {
    chip: 'border-danger-200/80 bg-gradient-to-br from-danger-50 to-danger-100/70 hover:border-danger-300',
    icon: 'text-danger-600',
    iconBg: 'bg-gradient-to-br from-danger-100 to-danger-200 text-danger-700',
    count: 'text-danger-700',
  },
  'cars-used': {
    chip: 'border-success-200/80 bg-gradient-to-br from-success-50 to-success-100/70 hover:border-success-300',
    icon: 'text-success-600',
    iconBg: 'bg-gradient-to-br from-success-100 to-success-200 text-success-700',
    count: 'text-success-700',
  },
  parts: {
    chip: 'border-brand-accent-200/80 bg-gradient-to-br from-brand-accent-50 to-brand-accent-100/70 hover:border-brand-accent-300',
    icon: 'text-brand-accent-600',
    iconBg: 'bg-gradient-to-br from-brand-accent-100 to-brand-accent-200 text-brand-accent-700',
    count: 'text-brand-accent-700',
  },
};

export const ALL_CATEGORY_VISUAL: CategoryVisual = {
  chip: 'border-transparent bg-brand-gradient text-white',
  icon: 'text-white',
  iconBg: 'bg-brand-gradient text-white',
  count: 'text-white',
};

export function categoryVisual(slug: string): CategoryVisual {
  return CATEGORY_VISUALS[slug] ?? ALL_CATEGORY_VISUAL;
}
