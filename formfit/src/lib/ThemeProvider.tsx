import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { palettes, type ColorSchemeName, type Palette, type ThemeMode } from './theme';

const THEME_KEY = 'formfit.theme.v1';

interface ThemeContextValue {
  mode: ThemeMode;
  scheme: ColorSchemeName;
  palette: Palette;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** Keeps the web document painted with the active palette so no light flash or white gutter appears. */
function paintDocument(palette: Palette) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  document.documentElement.style.backgroundColor = palette.bg;
  document.documentElement.style.colorScheme = palette.scheme;
  document.body.style.backgroundColor = palette.bg;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(THEME_KEY)
      .then((stored) => {
        if (alive && isThemeMode(stored)) setModeState(stored);
      })
      .catch(() => {
        /* storage unavailable: the system preference is a safe fallback */
      });
    return () => {
      alive = false;
    };
  }, []);

  const scheme: ColorSchemeName = mode === 'system' ? (system === 'light' ? 'light' : 'dark') : mode;
  const palette = palettes[scheme];

  useEffect(() => {
    paintDocument(palette);
  }, [palette]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      scheme,
      palette,
      setMode: (next) => {
        setModeState(next);
        void AsyncStorage.setItem(THEME_KEY, next).catch(() => undefined);
      },
      toggle: () => {
        const next: ThemeMode = scheme === 'dark' ? 'light' : 'dark';
        setModeState(next);
        void AsyncStorage.setItem(THEME_KEY, next).catch(() => undefined);
      },
    }),
    [mode, scheme, palette],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Palette {
  return useThemeContext().palette;
}

export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
