/**
 * EmptyState — zero-data placeholder with inline SVG illustration.
 *
 * Usage:
 *   <EmptyState
 *     icon="ledger"
 *     title="No entries yet"
 *     description="Add your first sale to get started."
 *     action={{ label: 'Add entry', onClick: () => navigate('/add') }}
 *   />
 *
 * icon:  'ledger' | 'customers' | 'chart' | 'search' | 'generic'
 *        (all are inline SVGs — zero extra deps)
 * action: optional { label, onClick, href }
 */
import Button from './Button';

// ── Inline SVG illustrations (simple, single-color, scalable) ──────────────

function LedgerIllustration() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="8" y="6" width="48" height="52" rx="6" fill="var(--primary-soft,#E6FAF8)" />
      <rect x="8" y="6" width="48" height="52" rx="6" stroke="var(--primary,#0D9488)" strokeWidth="2" />
      <rect x="16" y="20" width="24" height="3" rx="1.5" fill="var(--primary,#0D9488)" opacity=".5" />
      <rect x="16" y="28" width="32" height="3" rx="1.5" fill="var(--primary,#0D9488)" opacity=".35" />
      <rect x="16" y="36" width="20" height="3" rx="1.5" fill="var(--primary,#0D9488)" opacity=".25" />
      <circle cx="48" cy="48" r="12" fill="var(--primary,#0D9488)" />
      <path d="M44 48h8M48 44v8" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function CustomersIllustration() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="22" r="12" fill="var(--primary-soft,#E6FAF8)" stroke="var(--primary,#0D9488)" strokeWidth="2" />
      <path d="M20 22a12 12 0 1 1 24 0" fill="var(--primary-soft,#E6FAF8)" />
      <path d="M12 54c0-11.046 8.954-20 20-20s20 8.954 20 20" stroke="var(--primary,#0D9488)" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="48" cy="48" r="12" fill="var(--primary,#0D9488)" />
      <path d="M44 48h8M48 44v8" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function ChartIllustration() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="8" y="8" width="48" height="48" rx="8" fill="var(--primary-soft,#E6FAF8)" stroke="var(--primary,#0D9488)" strokeWidth="2" />
      <rect x="16" y="36" width="8"  height="16" rx="2" fill="var(--primary,#0D9488)" opacity=".4" />
      <rect x="28" y="28" width="8"  height="24" rx="2" fill="var(--primary,#0D9488)" opacity=".6" />
      <rect x="40" y="20" width="8"  height="32" rx="2" fill="var(--primary,#0D9488)" opacity=".9" />
    </svg>
  );
}

function SearchIllustration() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="28" cy="28" r="16" fill="var(--primary-soft,#E6FAF8)" stroke="var(--primary,#0D9488)" strokeWidth="2" />
      <path d="M40 40l12 12" stroke="var(--primary,#0D9488)" strokeWidth="3" strokeLinecap="round" />
      <path d="M22 28h12M28 22v12" stroke="var(--primary,#0D9488)" strokeWidth="2" strokeLinecap="round" opacity=".5" />
    </svg>
  );
}

function GenericIllustration() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="8" y="8" width="48" height="48" rx="12" fill="var(--primary-soft,#E6FAF8)" stroke="var(--primary,#0D9488)" strokeWidth="2" />
      <circle cx="32" cy="30" r="8" stroke="var(--primary,#0D9488)" strokeWidth="2" fill="none" />
      <path d="M32 42v4" stroke="var(--primary,#0D9488)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const ICONS = {
  ledger:    LedgerIllustration,
  customers: CustomersIllustration,
  chart:     ChartIllustration,
  search:    SearchIllustration,
  generic:   GenericIllustration,
};

// ── Component ──────────────────────────────────────────────────────────────

export default function EmptyState({
  icon = 'generic',
  title,
  description,
  action,
  className = '',
}) {
  const Illustration = ICONS[icon] ?? ICONS.generic;

  return (
    <div
      className={['flex flex-col items-center justify-center text-center py-12 px-6', className].join(' ')}
      role="status"
      aria-label={title}
    >
      {/* Floating illustration */}
      <div
        className="mb-5 d3-float"
        aria-hidden="true"
      >
        <Illustration />
      </div>

      {/* Text */}
      <p className="text-[16px] font-semibold mb-1.5" style={{ color: 'var(--text)' }}>
        {title}
      </p>
      {description && (
        <p className="text-[14px] leading-relaxed max-w-xs mb-6" style={{ color: 'var(--text-muted)' }}>
          {description}
        </p>
      )}

      {/* Optional action button */}
      {action && (
        <Button
          variant="primary"
          size="md"
          onClick={action.onClick}
          {...(action.href ? { as: 'a', href: action.href } : {})}
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
