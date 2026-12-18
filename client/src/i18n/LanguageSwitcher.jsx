import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Globe } from 'lucide-react';
import { useTranslation } from '../i18n/language-context';

/**
 * Global language selector.
 *
 * Dropdown is rendered via ReactDOM.createPortal into document.body so it
 * escapes every ancestor stacking context — including backdrop-filter
 * containers (.d3-topbar / .d3-glass) which create isolated stacking
 * contexts that prevent child z-index values from surfacing above sibling
 * page content.
 *
 * Position is computed from the trigger button's getBoundingClientRect()
 * so it stays anchored correctly on every page, screen size and scroll
 * position.
 */
const PORTAL_Z = 99999;

export default function LanguageSwitcher({ variant = 'light' }) {
  const { lang, setLang, languages } = useTranslation();
  const [open, setOpen] = useState(false);
  const [dropPos, setDropPos] = useState({ top: 0, left: 0, minWidth: 192 });

  const triggerRef = useRef(null);
  const dropRef    = useRef(null);
  // -- Close on outside click / Escape -----------------------------------
  useEffect(() => {
    if (!open) return undefined;
    const onMouse = (e) => {
      if (triggerRef.current && triggerRef.current.contains(e.target)) return;
      if (dropRef.current   && dropRef.current.contains(e.target))    return;
      setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onMouse);
    document.addEventListener('keydown',   onKey);
    return () => {
      document.removeEventListener('mousedown', onMouse);
      document.removeEventListener('keydown',   onKey);
    };
  }, [open]);

  // -- Compute dropdown position anchored to trigger ----------------------
  const computePos = () => {
    if (!triggerRef.current) return;
    const rect      = triggerRef.current.getBoundingClientRect();
    const vpH       = window.innerHeight;
    const dropH     = (languages ? languages.length : 4) * 54 + 16;
    const spaceBelow = vpH - rect.bottom;
    const openUp     = spaceBelow < dropH && rect.top > dropH;
    const top        = openUp ? rect.top - dropH - 4 : rect.bottom + 6;
    const left       = Math.max(8, rect.right - 192);
    setDropPos({ top, left, minWidth: Math.max(rect.width, 192) });
  };

  useLayoutEffect(() => { if (open) computePos(); }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handler = () => computePos();
    window.addEventListener('resize', handler);
    window.addEventListener('scroll', handler, { capture: true });
    return () => {
      window.removeEventListener('resize', handler);
      window.removeEventListener('scroll', handler, { capture: true });
    };
  }, [open]);

  const active = (languages || []).find((l) => l.code === lang) || (languages || [])[0];
  const dark   = variant === 'dark';

  const dropdown = open ? createPortal(
    <div
      ref={dropRef}
      role="listbox"
      aria-label="Select language"
      style={{
        position:   'fixed',
        top:        dropPos.top,
        left:       dropPos.left,
        minWidth:   dropPos.minWidth,
        zIndex:     PORTAL_Z,
        background: '#fff',
        border:     '1px solid #E7E5E4',
        borderRadius: 14,
        boxShadow:  '0 8px 32px rgba(0,0,0,0.14), 0 2px 8px rgba(0,0,0,0.08)',
        overflow:   'hidden',
      }}
    >
      {(languages || []).map((l) => (
        <button
          key={l.code}
          type="button"
          role="option"
          aria-selected={l.code === lang}
          onClick={() => { setLang(l.code); setOpen(false); }}
          style={{
            display:        'flex',
            alignItems:     'center',
            justifyContent: 'space-between',
            width:          '100%',
            padding:        '10px 14px',
            textAlign:      'left',
            background:     l.code === lang ? '#F0FDF4' : 'transparent',
            border:         'none',
            cursor:         'pointer',
            color:          '#1F2937',
            fontSize:       13.5,
            transition:     'background 0.12s',
          }}
          onMouseEnter={(e) => { if (l.code !== lang) e.currentTarget.style.background = '#F9FAFB'; }}
          onMouseLeave={(e) => { if (l.code !== lang) e.currentTarget.style.background = 'transparent'; }}
        >
          <span style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontWeight: 500 }}>{l.native}</span>
            <span style={{ fontSize: 11, color: '#A8A29E' }}>{l.label}</span>
          </span>
          {l.code === lang && (
            <Check size={15} style={{ color: '#064E3B', flexShrink: 0 }} />
          )}
        </button>
      ))}
    </div>,
    document.body
  ) : null;

  return (
    <div ref={triggerRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{
          display:     'flex',
          alignItems:  'center',
          gap:         6,
          padding:     '6px 10px',
          borderRadius: 8,
          fontSize:    13,
          fontWeight:  500,
          cursor:      'pointer',
          transition:  'background 0.12s',
          background:  dark ? 'rgba(255,255,255,0.08)' : '#F5F4F1',
          color:       dark ? 'rgba(255,255,255,0.85)' : '#57534E',
          border:      dark ? '1px solid rgba(255,255,255,0.12)' : '1px solid #E7E5E4',
          outline:     'none',  // removed in favour of focus-visible below
        }}
        onFocus={(e) => {
          // Only show ring on keyboard navigation, not mouse click
          // The :focus-visible CSS rule in index.css handles this globally,
          // but this element uses style={} so we apply it imperatively.
        }}
        className="focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[--focus] focus-visible:outline-none"
      >
        <Globe size={15} />
        <span className="hidden sm:inline">{active ? active.native : ''}</span>
      </button>
      {dropdown}
    </div>
  );
}
