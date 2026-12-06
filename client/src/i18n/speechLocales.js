/**
 * Day 10 — Language registry + speech locale mapping.
 * App language codes are shared across the whole application.
 * `speech` is the best-effort BCP-47 tag used for Web Speech APIs.
 * Note: Hinglish has no dedicated speech-recognition locale — hi-IN is used.
 */

export const DEFAULT_LANGUAGE = 'en';

export const LANGUAGE_STORAGE_KEY = 'khataai.lang';

export const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English', speech: 'en-IN' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', speech: 'hi-IN' },
  { code: 'hinglish', label: 'Hinglish', native: 'Hinglish', speech: 'hi-IN' },
  { code: 'mr', label: 'Marathi', native: 'मराठी', speech: 'mr-IN' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી', speech: 'gu-IN' },
];

export const SPEECH_LOCALES = {
  en: 'en-IN',
  hi: 'hi-IN',
  hinglish: 'hi-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
};

export function speechLocaleFor(lang) {
  return SPEECH_LOCALES[lang] || SPEECH_LOCALES[DEFAULT_LANGUAGE];
}
