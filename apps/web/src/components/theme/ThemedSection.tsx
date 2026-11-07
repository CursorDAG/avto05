'use client';

import { useTheme } from '@/contexts/ThemeContext';

interface ThemedSectionProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Wrapper для секций главной страницы с поддержкой тем.
 * Автоматически применяет классы в зависимости от активной темы.
 */
export function ThemedSection({ children, className = '' }: ThemedSectionProps) {
  const { theme } = useTheme();

  return (
    <div className={className} data-theme={theme}>
      {children}
    </div>
  );
}

/**
 * Утилита для получения цветовых классов в зависимости от темы
 */
export function useThemedClasses() {
  const { theme } = useTheme();

  const classes = {
    // Основной цвет (красный -> синий)
    primary: theme === 'mountains' ? 'theme-blue' : 'brand-red',

    // Акцентный цвет (остаётся зелёным в обеих темах)
    accent: 'theme-green',

    // Классы для разных элементов
    link: theme === 'mountains'
      ? 'text-theme-blue-600 hover:text-theme-blue-700'
      : 'text-brand-red-600 hover:text-brand-red-700',

    button: theme === 'mountains'
      ? 'bg-theme-blue-500 hover:bg-theme-blue-600 text-white'
      : 'bg-brand-red-500 hover:bg-brand-red-600 text-white',

    cardHover: theme === 'mountains'
      ? 'hover:border-theme-blue-300 hover:bg-theme-blue-50/30'
      : 'hover:border-brand-red-300 hover:bg-brand-red-50/30',

    badge: theme === 'mountains'
      ? 'bg-theme-blue-50 text-theme-blue-600'
      : 'bg-brand-red-50 text-brand-red-600',

    icon: theme === 'mountains'
      ? 'text-theme-blue-500'
      : 'text-brand-red-500',

    gradient: theme === 'mountains'
      ? 'from-theme-blue-50 to-theme-green-50'
      : 'from-brand-red-50 to-brand-red-100',
  };

  return { theme, classes };
}
