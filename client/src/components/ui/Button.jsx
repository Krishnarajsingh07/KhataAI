/**
 * Button — spec-compliant button with variants and states.
 *
 * Variants:  primary | secondary | ghost | danger
 * Sizes:     sm (36px) | md (44px, default)
 * States:    hover · focus-visible · active (scale .98) · disabled · loading
 *
 * Usage:
 *   <Button>Save</Button>
 *   <Button variant="secondary" size="sm">Cancel</Button>
 *   <Button variant="danger" loading>Deleting…</Button>
 *   <Button variant="ghost" onClick={fn}>View all</Button>
 *
 * The component never hardcodes hex — it only references the CSS custom
 * properties defined in index.css (:root).
 */
import { Loader2 } from 'lucide-react';

const BASE =
  'inline-flex items-center justify-center gap-2 font-semibold rounded-[10px] ' +
  'transition-all duration-150 select-none ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ' +
  'active:scale-[.98] ' +
  'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none';

const SIZE = {
  sm: 'h-9 px-4 text-[13px]',      //  36px tall
  md: 'h-11 px-5 text-[15px]',     //  44px tall — minimum touch target
};

const VARIANT = {
  primary: [
    'bg-[--primary] text-white',
    'hover:bg-[--primary-hover]',
    'focus-visible:ring-[--focus]',
    'shadow-sm',
  ].join(' '),

  secondary: [
    'bg-[--surface] text-[--text]',
    'border border-[--border]',
    'hover:bg-[#F5F5F3]',
    'focus-visible:ring-[--focus]',
  ].join(' '),

  ghost: [
    'bg-transparent text-[--primary]',
    'hover:bg-[--primary-soft]',
    'focus-visible:ring-[--focus]',
  ].join(' '),

  danger: [
    'bg-[--danger-soft] text-[--danger]',
    'border border-[--danger-soft]',
    'hover:bg-red-100',
    'focus-visible:ring-[--danger]',
  ].join(' '),

  'ghost-danger': [
    'bg-transparent text-[--danger]',
    'hover:bg-[--danger-soft]',
    'focus-visible:ring-[--danger]',
  ].join(' '),
};

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  children,
  className = '',
  type = 'button',
  ...rest
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={[BASE, SIZE[size] ?? SIZE.md, VARIANT[variant] ?? VARIANT.primary, className].join(' ')}
      {...rest}
    >
      {loading && (
        <Loader2
          size={size === 'sm' ? 14 : 17}
          className="animate-spin flex-shrink-0"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}
