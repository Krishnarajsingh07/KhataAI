import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import { useTranslation } from '../i18n/language-context';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#FAFAF8' }}>
        <div className="flex flex-col items-center gap-3">
          {/* Spinner */}
          <div
            className="w-10 h-10 rounded-full border-[3px]"
            style={{
              borderColor: '#D1FAE5',
              borderTopColor: '#047857',
              animation: 'spin 0.75s linear infinite',
            }}
          />
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          {/* Logo text */}
          <p className="text-[13px] font-semibold" style={{ color: '#78716C' }}>{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
