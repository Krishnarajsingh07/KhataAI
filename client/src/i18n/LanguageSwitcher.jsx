import { useEffect, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { useTranslation } from '../i18n/language-context';

/**
 * Global language selector. Changes the language for the entire application
 * and persists it in localStorage (survives refresh + login).
 */
export default function LanguageSwitcher({ variant = 'light' }) {
  const { lang, setLang, languages } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const active = languages.find((l) => l.code === lang) || languages[0];
  const dark = variant === 'dark';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition"
        style={{
          background: dark ? 'rgba(255,255,255,0.08)' : '#F5F4F1',
          color: dark ? 'rgba(255,255,255,0.85)' : '#57534E',
          border: dark ? '1px solid rgba(255,255,255,0.12)' : '1px solid #E7E5E4',
        }}
      >
        <Globe size={15} />
        <span className="hidden sm:inline">{active.native}</span>
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 mt-2 w-48 rounded-xl border bg-white shadow-lg overflow-hidden z-50"
          style={{ borderColor: '#E7E5E4' }}
        >
          {languages.map((l) => (
            <button
              key={l.code}
              type="button"
              role="option"
              aria-selected={l.code === lang}
              onClick={() => {
                setLang(l.code);
                setOpen(false);
              }}
              className="flex items-center justify-between w-full px-3.5 py-2.5 text-left text-[13.5px] transition hover:bg-stone-50"
              style={{ color: '#1F2937' }}
            >
              <span className="flex flex-col">
                <span className="font-medium">{l.native}</span>
                <span className="text-[11px]" style={{ color: '#A8A29E' }}>{l.label}</span>
              </span>
              {l.code === lang && <Check size={15} style={{ color: '#064E3B' }} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
