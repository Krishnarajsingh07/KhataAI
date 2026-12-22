/**
 * Toast — auto-dismissing notification.
 *
 * Changes from previous version:
 *  - Bottom-center on mobile (≤ 639px), top-right on desktop (≥ 640px)
 *  - Added `warning` variant
 *  - Slide-in animation (respects prefers-reduced-motion)
 *  - Dismiss button for a11y
 *  - Longer default dismiss timeout (4s) with prop override
 *
 * type: 'success' | 'error' | 'warning'
 *
 * Usage:
 *   {toast && (
 *     <Toast
 *       message="Entry saved ✓"
 *       type="success"
 *       onClose={() => setToast(null)}
 *     />
 *   )}
 */
import { AlertTriangle, CheckCircle, X, XCircle } from 'lucide-react';
import { useEffect } from 'react';

const VARIANTS = {
  success: {
    icon:        CheckCircle,
    iconColor:   'var(--success, #059669)',
    bg:          'var(--success-soft, #ECFDF5)',
    border:      '#A7F3D0',
    text:        'var(--token-success-fg, #064E3B)',
  },
  error: {
    icon:        XCircle,
    iconColor:   'var(--danger, #DC2626)',
    bg:          'var(--danger-soft, #FEF2F2)',
    border:      '#FECACA',
    text:        'var(--token-danger-fg, #7F1D1D)',
  },
  warning: {
    icon:        AlertTriangle,
    iconColor:   'var(--warning, #D97706)',
    bg:          'var(--warning-soft, #FFFBEB)',
    border:      '#FDE68A',
    text:        'var(--token-warning-fg, #78350F)',
  },
};

export default function Toast({
  message,
  type = 'success',
  onClose,
  duration = 4000,
  action = null,
}) {
  useEffect(() => {
    const t = setTimeout(onClose, duration);
    return () => clearTimeout(t);
  }, [onClose, duration]);

  const variant = VARIANTS[type] ?? VARIANTS.success;
  const Icon    = variant.icon;

  return (
    <>
      {/*
        Positioning strategy:
          mobile  (< 640px): fixed bottom-center, above safe-area inset
          desktop (≥ 640px): fixed top-right corner
        Both layers use z-[9999] so they appear above modals.
      */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={[
          // Mobile: bottom-center
          'fixed bottom-safe-6 left-1/2 -translate-x-1/2 w-[calc(100vw-32px)] max-w-sm',
          // Desktop: top-right
          'sm:bottom-auto sm:top-6 sm:right-6 sm:left-auto sm:translate-x-0 sm:w-auto sm:max-w-sm',
          'z-[9999]',
          // Animation: slide up on mobile, slide down on desktop
          'animate-[toastIn_200ms_ease-out_both]',
        ].join(' ')}
        style={{
          background:   variant.bg,
          border:       `1px solid ${variant.border}`,
          color:        variant.text,
          borderRadius: '12px',
          boxShadow:    '0 8px 24px rgba(0,0,0,.12)',
          padding:      '12px 14px',
          display:      'flex',
          alignItems:   'flex-start',
          gap:          '10px',
          // safe-area bottom for iOS notch / home bar
          marginBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <Icon
          size={18}
          style={{ color: variant.iconColor, flexShrink: 0, marginTop: '1px' }}
          aria-hidden="true"
        />
        <span className="flex-1 text-[13.5px] font-medium leading-snug">
          {message}
        </span>
        {action && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); action.onClick(); onClose(); }}
            className="flex-shrink-0 text-[13px] font-bold text-[#047857] hover:underline px-2"
          >
            {action.label}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="flex-shrink-0 rounded-md p-0.5 hover:opacity-70 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
          style={{ color: variant.text, opacity: 0.6 }}
        >
          <X size={15} />
        </button>
      </div>

      {/* Keyframe injected once — Tailwind JIT won't generate arbitrary @keyframes */}
      <style>{`
        @keyframes toastIn {
          from { opacity: 0; transform: translateY(8px) translateX(-50%); }
          to   { opacity: 1; transform: translateY(0)   translateX(-50%); }
        }
        @media (min-width: 640px) {
          @keyframes toastIn {
            from { opacity: 0; transform: translateY(-8px); }
            to   { opacity: 1; transform: translateY(0); }
          }
        }
        @media (prefers-reduced-motion: reduce) {
          @keyframes toastIn { from { opacity: 0; } to { opacity: 1; } }
        }
      `}</style>
    </>
  );
}
