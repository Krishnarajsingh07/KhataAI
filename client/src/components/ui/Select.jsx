/**
 * Select — styled native select matching the indigo design system.
 *
 * Usage:
 *   <Select
 *     id="status"
 *     label="Status"
 *     value={status}
 *     onChange={e => setStatus(e.target.value)}
 *     error={errors.status}
 *   >
 *     <option value="all">All</option>
 *     <option value="pending">Pending</option>
 *   </Select>
 */
export default function Select({
  label,
  error,
  helper,
  required,
  id,
  className = '',
  ...props
}) {
  const descId = error ? `${id}-error` : helper ? `${id}-hint` : undefined;

  return (
    <div>
      {label && (
        <label
          htmlFor={id}
          className="block text-[13px] font-semibold mb-1.5 select-none"
          style={{ color: 'var(--text)' }}
        >
          {label}
          {required && (
            <span className="ml-0.5 text-[--danger,#DC2626]" aria-hidden="true">
              {' '}*
            </span>
          )}
        </label>
      )}

      <select
        id={id}
        aria-required={required || undefined}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={descId}
        className={[
          'w-full h-11 text-[15px] rounded-[10px] border outline-none transition-all duration-150',
          'pl-3.5 pr-3.5',
          'bg-[--surface]',
          Boolean(error)
            ? 'border-[--danger] bg-[--danger-soft]'
            : 'border-[--border]',
          'placeholder:text-[#C4C0BB]',
          'focus-visible:ring-2 focus-visible:ring-[--focus] focus-visible:ring-offset-1',
          className,
        ].join(' ').trim()}
        style={{
          color: 'var(--text)',
          borderColor: Boolean(error) ? 'var(--danger)' : undefined,
          ...(props.style || {}),
        }}
        {...props}
        style={undefined}
      />

      {Boolean(error) && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-[13px] font-medium" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}

      {!Boolean(error) && helper && (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px]" style={{ color: 'var(--muted)' }}>
          {helper}
        </p>
      )}
    </div>
  );
}
