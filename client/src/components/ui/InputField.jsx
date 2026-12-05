/**
 * Reusable labeled input field with error state.
 * Emerald green focus ring, consistent with the KhataAI design system.
 */
export default function InputField({ label, error, className = '', children, ...props }) {
  return (
    <div>
      {label && (
        <label
          htmlFor={props.id}
          className="block text-[12.5px] font-semibold mb-1.5"
          style={{ color: '#57534E' }}
        >
          {label}
        </label>
      )}
      <div className="relative">
        <input
          {...props}
          className={`w-full px-4 py-3.5 text-[14px] rounded-xl border outline-none transition-all duration-150
            ${error
              ? 'border-red-300 bg-red-50'
              : 'border-[#E7E5E4] bg-white'
            }
            placeholder:text-[#C4C0BB] text-[#1A1A1A] ${className}`}
          style={{
            borderColor: error ? '#FCA5A5' : '#E7E5E4',
            background: error ? '#FEF2F2' : 'white',
            ...(props.style || {}),
          }}
          onFocus={(e) => {
            e.target.style.borderColor = '#047857';
            e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)';
          }}
          onBlur={(e) => {
            e.target.style.borderColor = error ? '#FCA5A5' : '#E7E5E4';
            e.target.style.boxShadow = 'none';
          }}
        />
        {children}
      </div>
      {error && (
        <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{error}</p>
      )}
    </div>
  );
}
