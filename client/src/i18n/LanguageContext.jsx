import { useCallback, useEffect, useMemo, useState } from 'react';
import { LanguageContext } from './language-context';
import translations from './translations';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  LANGUAGES,
  SPEECH_LOCALES,
} from './speechLocales';

const interpolate = (str, vars) => {
  if (!vars || typeof str !== 'string') return str;
  return str.replace(/\{(\w+)\}/g, (match, key) =>
    vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : match
  );
};

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved && translations[saved]) return saved;
    } catch {
      /* localStorage unavailable */
    }
    return DEFAULT_LANGUAGE;
  });

  const setLang = useCallback((next) => {
    if (!translations[next]) return;
    setLangState(next);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      /* localStorage unavailable */
    }
  }, []);

  // Keep <html lang> in sync (Hinglish maps to Hindi for accessibility tools).
  useEffect(() => {
    const htmlLang = lang === 'hinglish' ? 'hi' : lang;
    document.documentElement.setAttribute('lang', htmlLang);
  }, [lang]);

  const t = useCallback(
    (key, vars) => {
      const dict = translations[lang] || {};
      const fallback = translations[DEFAULT_LANGUAGE] || {};
      const raw = dict[key] !== undefined ? dict[key] : fallback[key];
      return interpolate(raw !== undefined ? raw : key, vars);
    },
    [lang]
  );

  const speechLocale = SPEECH_LOCALES[lang] || SPEECH_LOCALES[DEFAULT_LANGUAGE];

  const value = useMemo(
    () => ({ lang, setLang, t, languages: LANGUAGES, speechLocale }),
    [lang, setLang, t, speechLocale]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
