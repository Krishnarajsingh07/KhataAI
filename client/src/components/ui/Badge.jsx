/**
 * Badge — small status pill.
 *
 * Variants:  received | due | delete | neutral | info
 * Sizes:     sm (default) | md
 *
 * Usage:
 *   <Badge variant="received">₹42,500 received</Badge>
 *   <Badge variant="due" size="md">₹8,300 due</Badge>
 *   <Badge variant="delete">Deleted</Badge>
 *   <Badge variant="neutral">Draft</Badge>
 *   <Badge variant="info">Pending</Badge>
 */
export default function Badge({
  variant = 'neutral',
  size = 'sm',
  children,
  className = '',
}) {
  const STYLE = {
    received: {
      bg: 'var(--success-soft)',
      color: 'var(--received)',
      border: 'var(--received)',
    },
    due: {
      bg: 'var(--warning-soft)',
      color: 'var(--due)',
      border: 'var(--due)',
    },
    delete: {
      bg: 'var(--danger-soft)',
      color: 'var(--delete)',
      border: 'var(--delete)',
    },
    neutral: {
      bg: '#F3F4F6',
      color: '#4B5563',
      border: '#E5E7EB',
    },
    info: {
      bg: 'var(--primary-soft)',
      color: 'var(--primary)',
      border: 'var(--primary)',
    },
  };

  const SIZE = {
    sm: 'px-2 py-0.5 rounded-full text-[11px] font-bold',
    md: 'px-2.5 py-1 rounded-full text-[12px] font-semibold',
  };

  const s = STYLE[variant] ?? STYLE.neutral;

  return (
    <span
      className={[
        'inline-flex items-center gap-1',
        'border border-solid',
        'whitespace-nowrap',
        SIZE[size] ?? SIZE.sm,
        className,
      ].join(' ').trim()}
      style={{
        backgroundColor: s.bg,
        color: s.color,
        borderColor: s.border,
      }}
    >
      {children}
    </span>
  );
}
