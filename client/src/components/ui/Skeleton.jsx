/**
 * Skeleton — shimmer placeholder for loading states.
 *
 * Usage:
 *   <Skeleton />                       single text line
 *   <Skeleton width="60%" />           shorter line
 *   <Skeleton variant="rect" h={80} /> block (e.g. card)
 *   <Skeleton variant="circle" w={40} h={40} /> avatar
 *   <SkeletonCard />                   pre-built stat card skeleton
 *   <SkeletonRow />                    pre-built list-row skeleton
 *
 * Respects prefers-reduced-motion — shimmer stops, faded shape remains.
 */

/** Base shimmer atom */
export default function Skeleton({
  variant = 'line',
  w,
  h,
  width,
  height,
  className = '',
  style = {},
}) {
  const resolvedW = width ?? w;
  const resolvedH = height ?? h;

  const baseStyle = {
    width:        resolvedW ?? (variant === 'line' ? '100%' : undefined),
    height:       resolvedH ?? (variant === 'line' ? '14px' : undefined),
    borderRadius: variant === 'circle' ? '9999px' : variant === 'rect' ? '10px' : '6px',
    ...style,
  };

  return (
    <div
      className={['d3-skel', className].join(' ')}
      style={baseStyle}
      aria-hidden="true"
      role="presentation"
    />
  );
}

/** Stat-card skeleton — matches the 4 dashboard summary cards */
export function SkeletonCard({ className = '' }) {
  return (
    <div
      className={[
        'bg-[--surface] rounded-[14px] border border-[--border]',
        'shadow-[0_2px_8px_rgba(0,0,0,.06)]',
        'p-5 space-y-3',
        className,
      ].join(' ')}
      aria-hidden="true"
      role="presentation"
    >
      {/* Icon chip placeholder */}
      <Skeleton variant="rect" w={40} h={40} />
      {/* Big number */}
      <Skeleton width="55%" h={28} />
      {/* Label */}
      <Skeleton width="40%" h={13} />
    </div>
  );
}

/** List-row skeleton — matches customer / transaction list items */
export function SkeletonRow({ className = '' }) {
  return (
    <div
      className={['flex items-center gap-3 py-3', className].join(' ')}
      aria-hidden="true"
      role="presentation"
    >
      {/* Avatar */}
      <Skeleton variant="circle" w={36} h={36} className="flex-shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton width="45%" h={14} />
        <Skeleton width="30%" h={12} />
      </div>
      {/* Amount */}
      <Skeleton width={56} h={16} />
    </div>
  );
}

/** Full-page loading grid — 4 stat cards + 3 list rows */
export function SkeletonDashboard() {
  return (
    <div aria-label="Loading…" role="status">
      <span className="sr-only">Loading dashboard…</span>
      <div className="grid grid-cols-2 gap-3 mb-6">
        {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
      </div>
      <div className="bg-[--surface] rounded-[14px] border border-[--border] shadow-[0_2px_8px_rgba(0,0,0,.06)] px-4 divide-y divide-[--border]">
        {[0, 1, 2].map((i) => <SkeletonRow key={i} />)}
      </div>
    </div>
  );
}
