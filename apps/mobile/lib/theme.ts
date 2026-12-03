import { useEffect, useState } from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type ColorMode = 'light' | 'dark' | 'system';
export type ResolvedColorMode = 'light' | 'dark';

export const COLOR_MODE_STORAGE_KEY = 'avto05.colorMode';

const lightColors = {
  brandRed: '#E11D2B',
  brandRedDark: '#B91722',
  bg: '#FFFFFF',
  bgMuted: '#F5F5F5',
  text: '#0A0A0A',
  mutedText: '#6B7280',
  border: '#E5E7EB',
  danger: '#DC2626',
  // warning уже есть в docs/DESIGN_SYSTEM.md (amber-*); в мобильной теме
  // зеркалим его для плашек «номер не подтверждён».
  warning: '#B45309',
  success: '#16A34A',
} as const;

const darkColors = {
  brandRed: '#F43F5E',
  brandRedDark: '#E11D2B',
  bg: '#0F172A',
  bgMuted: '#1E293B',
  text: '#F8FAFC',
  mutedText: '#94A3B8',
  border: '#334155',
  danger: '#F87171',
  warning: '#FBBF24',
  success: '#4ADE80',
} as const;

export type ThemeColors = {
  brandRed: string;
  brandRedDark: string;
  bg: string;
  bgMuted: string;
  text: string;
  mutedText: string;
  border: string;
  danger: string;
  warning: string;
  success: string;
};

export const palettes: Record<ResolvedColorMode, ThemeColors> = {
  light: lightColors,
  dark: darkColors,
};

export const colors = lightColors;

export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const radius = {
  none: 0,
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  full: 9999,
} as const;

export const fontSize = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
} as const;

export const theme = {
  light: { colors: lightColors, spacing, radius, fontSize },
  dark: { colors: darkColors, spacing, radius, fontSize },
} as const;
export type Theme = typeof theme;

function isColorMode(value: unknown): value is ColorMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function resolveColorMode(
  override: ColorMode,
  systemScheme: ColorSchemeName,
): ResolvedColorMode {
  if (override === 'light' || override === 'dark') return override;
  return systemScheme === 'dark' ? 'dark' : 'light';
}

export async function loadStoredColorMode(): Promise<ColorMode> {
  try {
    const raw = await SecureStore.getItemAsync(COLOR_MODE_STORAGE_KEY);
    return isColorMode(raw) ? raw : 'system';
  } catch {
    return 'system';
  }
}

export async function saveColorMode(mode: ColorMode): Promise<void> {
  await SecureStore.setItemAsync(COLOR_MODE_STORAGE_KEY, mode);
}

export type UseColorMode = {
  override: ColorMode;
  resolved: ResolvedColorMode;
  isReady: boolean;
  setOverride: (mode: ColorMode) => Promise<void>;
};

export function useColorMode(): UseColorMode {
  const [override, setOverrideState] = useState<ColorMode>('system');
  const [systemScheme, setSystemScheme] = useState<ColorSchemeName>(Appearance.getColorScheme());
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadStoredColorMode().then((stored) => {
      if (!cancelled) {
        setOverrideState(stored);
        setIsReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme);
    });
    return () => sub.remove();
  }, []);

  const setOverride = async (mode: ColorMode): Promise<void> => {
    setOverrideState(mode);
    await saveColorMode(mode);
  };

  return {
    override,
    resolved: resolveColorMode(override, systemScheme),
    isReady,
    setOverride,
  };
}

export function useThemeColors(): ThemeColors {
  const { resolved } = useColorMode();
  return palettes[resolved];
}
