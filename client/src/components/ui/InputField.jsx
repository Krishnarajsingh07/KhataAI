/**
 * InputField — spec-compliant labeled input.
 *
 * Changes from previous version:
 *  - Label is ALWAYS above the field (never placeholder-only)
 *  - `prefix` prop renders a ₹ / other prefix inside the field
 *  - `helper` prop renders muted hint text below (when no error)
 *  - `error` prop wires up aria-describedby for accessibility
 *  - Focus ring uses --focus CSS var (no hardcoded hex)
 *  - `required` prop adds a visual asterisk + aria-required
 *
 * All other props (type, value, onChange, placeholder, …) pass through.
 *
 * Usage:
 *   <InputField
 *     id="amount"
 *     label="Amount"
 *     prefix="₹"
 *     type="number"
 *     inputMode="numeric"
 *     value={amount}
 *     onChange={e => setAmount(e.target.value)}
 *     error={errors.amount}
 *     helper="Enter the sale amount"
 *     required
 *   />
 */
export default function InputField({
  label,
  error,
  helper,
  prefix,
  suffix,
  className = '',
  children,         // legacy slot for icon-buttons inside the field
  required,
  id,
  ...props
}) {
  const descId   = error  ? `${id}-error`  : helper ? `${id}-hint` : undefined;
  const hasError = Boolean(error);

  return (
    <div>
      {/* Label — always rendered above the field */}
      {label && (
        <label
          htmlFor={id}
          className="block text-[13px] font-semibold mb-1.5 select-none"
          style={{ color: 'var(--text, #1C1917)' }}
        >
          {label}
          {required && (
            <span
              className="ml-0.5 text-[--danger,#DC2626]"
              aria-hidden="true"
            >
              {' '}*
            </span>
          )}
        </label>
      )}

      {/* Input wrapper */}
      <div className="relative flex items-center">
        {/* Prefix (e.g. ₹) */}
        {prefix && (
          <span
            className="absolute left-3.5 text-[15px] font-semibold select-none pointer-events-none"
            style={{ color: 'var(--text-muted, #A8A29E)' }}
            aria-hidden="true"
          >
            {prefix}
          </span>
        )}

        <input
          id={id}
          aria-required={required || undefined}
          aria-invalid={hasError || undefined}
          aria-describedby={descId}
          className={[
            'w-full h-11 text-[15px] rounded-[10px] border outline-none transition-all duration-150',
            prefix  ? 'pl-8'  : 'pl-3.5',
            suffix || children ? 'pr-10' : 'pr-3.5',
            hasError
              ? 'border-[--danger] bg-[--danger-soft]'
              : 'border-[--border] bg-[--surface]',
            'placeholder:text-[#C4C0BB]',
            'focus-visible:ring-2 focus-visible:ring-[--focus] focus-visible:ring-offset-1',
            className,
          ].join(' ')}
          style={{
            color:       'var(--text, #1C1917)',
            borderColor: hasError ? 'var(--danger, #DC2626)' : undefined,
            ...(props.style || {}),
          }}
          onFocus={(e) => {
            if (!hasError) {
              e.target.style.borderColor = 'var(--focus, #0D9488)';
              e.target.style.boxShadow   = '0 0 0 2px rgba(13,148,136,0.15)';
            }
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            e.target.style.borderColor = hasError ? 'var(--danger, #DC2626)' : '';
            e.target.style.boxShadow   = '';
            props.onBlur?.(e);
          }}
          {...props}
          style={undefined}  // already applied above; prevent double-apply
        />

        {/* Suffix or legacy children slot (e.g. show/hide password button) */}
        {(suffix || children) && (
          <div className="absolute right-3 flex items-center" aria-hidden={!children}>
            {suffix || children}
          </div>
        )}
      </div>

      {/* Error message */}
      {hasError && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 text-[13px] font-medium"
          style={{ color: 'var(--danger, #DC2626)' }}
        >
          {error}
        </p>
      )}

      {/* Helper text — only shown when no error */}
      {!hasError && helper && (
        <p
          id={`${id}-hint`}
          className="mt-1.5 text-[13px]"
          style={{ color: 'var(--text-muted, #A8A29E)' }}
        >
          {helper}
        </p>
      )}
    </div>
  );
}
