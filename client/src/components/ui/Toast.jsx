import { CheckCircle, XCircle } from 'lucide-react';
import { useEffect } from 'react';

/**
 * Simple auto-dismissing toast. Parent controls visibility via onClose.
 * type: 'success' | 'error'
 */
export default function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [onClose]);

  const isSuccess = type === 'success';

  return (
    <div
      className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-[13px] font-medium max-w-sm"
      style={{
        background: isSuccess ? '#ECFDF5' : '#FEF2F2',
        borderColor: isSuccess ? '#A7F3D0' : '#FECACA',
        color: isSuccess ? '#065F46' : '#991B1B',
      }}
    >
      {isSuccess
        ? <CheckCircle size={17} style={{ color: '#10B981', flexShrink: 0 }} />
        : <XCircle size={17} style={{ color: '#EF4444', flexShrink: 0 }} />
      }
      <span>{message}</span>
    </div>
  );
}
