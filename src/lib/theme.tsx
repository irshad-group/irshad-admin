import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

/**
 * Three-state theme: light, dark, or follow the operating system.
 *
 * "System" is a real third state, not the absence of a choice — someone whose
 * laptop switches at dusk wants the admin to switch with it, and that is
 * different from having picked light and meant it.
 *
 * The class is applied to <html> by an inline script in `index.html` before
 * first paint. This module takes over afterwards and must agree with it on
 * both the storage key and the class name.
 */

export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'irshad-admin:theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function readStored(): ThemeMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return 'system';
  }
}

function resolve(mode: ThemeMode): 'light' | 'dark' {
  if (mode !== 'system') return mode;
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

interface ThemeValue {
  /** What the editor chose. */
  mode: ThemeMode;
  /** What that currently means — `system` resolved against the OS. */
  resolved: 'light' | 'dark';
  setMode: (next: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readStored);
  const [resolved, setResolved] = useState<'light' | 'dark'>(() => resolve(readStored()));

  useEffect(() => {
    const apply = () => {
      const next = resolve(mode);
      setResolved(next);
      document.documentElement.classList.toggle('dark', next === 'dark');
    };

    apply();

    // Only while following the system does an OS change mean anything. An
    // explicit choice must survive the machine switching at sunset.
    if (mode !== 'system') return;
    const media = window.matchMedia(DARK_QUERY);
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [mode]);

  const setMode = useCallback((next: ThemeMode) => {
    try {
      // "system" is stored as the absence of a key, so the inline script's
      // fallback and an explicit choice of system cannot disagree.
      if (next === 'system') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* Private mode. The choice still applies for this session. */
    }
    setModeState(next);
  }, []);

  const value = useMemo<ThemeValue>(
    () => ({ mode, resolved, setMode }),
    [mode, resolved, setMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside <ThemeProvider>.');
  return value;
}
