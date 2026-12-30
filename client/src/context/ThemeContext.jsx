// ThemeContext — manages light/dark theme preference.
//
// Persists the choice in localStorage (key 'khataai-theme') so it survives
// logout, login and browser refresh. Applies a 'dark' class to <html> so
// Tailwind's dark: variants and CSS variable overrides take effect.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    try {
      const stored = localStorage.getItem('khataai-theme');
      if (stored === 'light' || stored === 'dark') return stored;
    } catch {}
    // Fall back to system preference
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  });

  const isDark = theme === 'dark';

  const applyTheme = useCallback((t) => {
    const root = document.documentElement;
    if (t === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try { localStorage.setItem('khataai-theme', t); } catch {}
  }, []);

  const setTheme = useCallback((t) => {
    const resolved = t === 'system'
      ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : t;
    setThemeState(resolved);
    applyTheme(resolved);
  }, [applyTheme]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme, applyTheme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, isDark }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}