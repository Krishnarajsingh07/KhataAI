import { createContext, useContext } from 'react';

export const LanguageContext = createContext(null);

/**
 * Access the active language + translation helper.
 * Returns { lang, setLang, t, languages, speechLocale }.
 */
export function useTranslation() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useTranslation must be used inside LanguageProvider');
  return ctx;
}
