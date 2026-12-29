import { useCallback } from 'react';

const ICON_STYLE = {
  received: { bg: 'var(--success-soft)', color: 'var(--received)' },
  due:      { bg: 'var(--warning-soft)', color: 'var(--due)' },
  delete:   { bg: 'var(--danger-soft)', color: 'var(--delete)' },
  default:  { bg: 'var(--primary-soft)', color: 'var(--primary)' },
};

export default function StatCard({
  icon: Icon,
  label,
  value,
  desc,
  accent,
  onClick,
}) {
  const style = accent && ICON_STYLE[accent] ? ICON_STYLE[accent] : ICON_STYLE.default;
  const handleClick = useCallback(() => onClick?.(), [onClick]);

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!onClick}
      className={[
        'card-3d',
        'flex flex-col gap-3 min-h-[150px]',
        onClick ? 'cursor-pointer' : '',
      ].join(' ').trim()}
      style={{ padding: '24px' }}
    >
      <div
        className="w-[52px] h-[52px] rounded-lg flex items-center justify-center"
        style={{ background: style.bg, color: style.color }}
      >
        <Icon size={24} />
      </div>

      <p className="text-[15px] font-medium text-[var(--muted)]" style={{ marginTop: '12px' }}>
        {label}
      </p>
      <p className="text-[32px] font-bold text-[var(--text)]" style={{ fontVariantNumeric: 'tabular-nums', marginTop: '12px', marginBottom: '0' }}>
        {value}
      </p>
      {desc && (
        <p className="text-[12px] text-[var(--muted)]" style={{ marginTop: '4px' }}>{desc}</p>
      )}
    </button>
  );
}
