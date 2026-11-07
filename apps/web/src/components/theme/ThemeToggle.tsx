'use client';

import { Mountain } from 'lucide-react';

import { useTheme } from '@/contexts/ThemeContext';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="flex h-10 w-10 items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-700 transition-all hover:bg-neutral-50 hover:border-neutral-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 data-[active=true]:bg-gradient-to-br data-[active=true]:from-theme-blue-50 data-[active=true]:to-theme-green-50 data-[active=true]:border-theme-blue-300 data-[active=true]:text-theme-blue-600"
      data-active={theme === 'mountains'}
      aria-label="Переключить тему дизайна"
      title={theme === 'mountains' ? 'Стандартная тема' : 'Тема "Горы Кавказа"'}
    >
      <Mountain className="h-5 w-5 pointer-events-none" aria-hidden />
    </button>
  );
}
