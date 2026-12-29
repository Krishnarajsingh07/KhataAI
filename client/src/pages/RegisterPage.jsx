import { Eye, EyeOff, Loader2, Lock, Mail, Phone, User } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import { useTranslation } from '../i18n/language-context';
import { passwordStrength, validateRegisterForm } from '../utils/validators';

const INK = '#1E1B4B';

// ─── KhataAI Logo Mark ─────────────────────────────────────────────────────

function KhataLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-white flex-shrink-0"
        style={{ background: 'linear-gradient(135deg, #4F46E5, #312E81)', fontSize: 18 }}
      >
        K
      </div>
      <span className="font-bold text-xl tracking-tight" style={{ color: INK, letterSpacing: '-0.02em' }}>
        Khata <span style={{ color: '#F59E0B' }}>AI</span>
      </span>
    </div>
  );
}

// ─── Styled Input ──────────────────────────────────────────────────────────

function StyledInput({ icon: Icon, error, children, ...props }) {
  return (
    <div>
      <div className="relative">
        {Icon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2">
            <Icon size={16} style={{ color: 'var(--muted)' }} />
          </div>
        )}
        <input
          {...props}
          className={`w-full ${Icon ? 'pl-10' : 'pl-3.5'} pr-${children ? '10' : '3.5'} py-3 h-[52px] text-[14px] rounded-xl border outline-none transition-all`}
          style={{
            borderColor: error ? '#FCA5A5' : '#C7D2FE',
            background: error ? '#FEF2F2' : '#FFFFFF',
            color: INK,
            paddingRight: children ? '40px' : '14px',
          }}
          onFocus={(e) => { e.target.style.borderColor = '#4F46E5'; e.target.style.boxShadow = '0 0 0 3px rgba(79,70,229,0.12)'; }}
          onBlur={(e) => { e.target.style.borderColor = error ? '#FCA5A5' : '#C7D2FE'; e.target.style.boxShadow = 'none'; }}
        />
        {children}
      </div>
      {error && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#B91C1C' }}>{error}</p>}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────

export default function RegisterPage() {
  const { register } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const strength = passwordStrength(form.password, t);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    if (serverError) setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const fieldErrors = validateRegisterForm(form, t);
    if (Object.keys(fieldErrors).length) { setErrors(fieldErrors); return; }
    setLoading(true);
    setServerError('');
    try {
      await register(form.name.trim(), form.email.trim(), form.phone.trim(), form.password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(err.response?.data?.message || t('auth.serverRegisterFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-10 bg-[#EEF2FF] text-[#1E1B4B] overflow-x-hidden">
      <div className="w-full max-w-[440px]">

        {/* Logo */}
        <div className="mb-7">
          <KhataLogo />
        </div>

        {/* Heading */}
        <div className="mb-7">
          <h1 className="text-[28px] font-bold leading-tight mb-1.5" style={{ color: INK, letterSpacing: '-0.03em' }}>
            {t('auth.createAccountTitle')}
          </h1>
          <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
            {t('auth.createAccountSubtitle')}
          </p>
        </div>

        {/* Card */}
        <div
          className="card-3d p-7 bg-[#FFFFFF] border-[#C7D2FE]"
        >
          {serverError && (
            <div className="mb-5 px-4 py-3 rounded-xl text-[13px] font-medium"
              style={{ background: 'var(--danger-soft)', border: '1px solid #FECACA', color: '#B91C1C' }}>
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">

            {/* Full Name */}
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
                {t('auth.fullName')}
              </label>
              <StyledInput
                icon={User}
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Ramesh Kumar"
                error={errors.name}
              />
            </div>

            {/* Email + Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
                  {t('auth.emailAddress')}
                </label>
                <StyledInput
                  icon={Mail}
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="ramesh@example.com"
                  error={errors.email}
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>
                  {t('auth.mobileNumber')}
                </label>
                <div>
                  <div className="relative">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center">
                      <Phone size={15} style={{ color: 'var(--muted)' }} />
                    </div>
                    <span
                      className="absolute left-9 top-1/2 -translate-y-1/2 text-[13px] font-semibold"
                      style={{ color: 'var(--muted)' }}
                    >
                      +91
                    </span>
                    <input
                      id="phone"
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      value={form.phone}
                      onChange={handleChange}
                      placeholder="98765 43210"
                      maxLength={10}
                      className="w-full pl-16 pr-3.5 py-3 h-[52px] text-[14px] rounded-xl border outline-none transition-all"
                      style={{
                        borderColor: errors.phone ? '#FCA5A5' : '#C7D2FE',
                        background: errors.phone ? '#FEF2F2' : '#FFFFFF',
                        color: INK,
                      }}
                      onFocus={(e) => { e.target.style.borderColor = '#4F46E5'; e.target.style.boxShadow = '0 0 0 3px rgba(79,70,229,0.12)'; }}
                      onBlur={(e) => { e.target.style.borderColor = errors.phone ? '#FCA5A5' : '#C7D2FE'; e.target.style.boxShadow = 'none'; }}
                    />
                  </div>
                  {errors.phone && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#B91C1C' }}>{errors.phone}</p>}
                </div>
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>{t('auth.passwordLabel')}</label>
              <StyledInput
                icon={Lock}
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.password}
                onChange={handleChange}
                placeholder={t('auth.passwordMinPlaceholder')}
                error={errors.password}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 transition"
                  style={{ color: 'var(--muted)' }}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </StyledInput>
              {/* Strength bar */}
              {form.password && (
                <div className="mt-2 space-y-1">
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#C7D2FE' }}>
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${(strength.score / 4) * 100}%`, background: '#4F46E5' }}
                    />
                  </div>
                  <p className="text-[12px] font-medium" style={{ color: 'var(--muted)' }}>{strength.label}</p>
                </div>
              )}
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-[12.5px] font-semibold mb-1.5" style={{ color: 'var(--muted)' }}>{t('auth.confirmPasswordLabel')}</label>
              <StyledInput
                icon={Lock}
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={handleChange}
                placeholder={t('auth.confirmPasswordPlaceholder')}
                error={errors.confirmPassword}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 transition"
                  style={{ color: 'var(--muted)' }}
                >
                  {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </StyledInput>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="btn-3d w-full flex items-center justify-center gap-2 py-3 h-[52px] text-white font-bold text-[15px] disabled:opacity-60 disabled:cursor-not-allowed mt-2"
            >
              {loading && <Loader2 size={18} className="animate-spin" />}
              {loading ? t('auth.creatingAccount') : t('auth.createAccountCta')}
            </button>
          </form>
        </div>

        <p className="text-center text-[13.5px] mt-6" style={{ color: 'var(--muted)' }}>
          {t('auth.haveAccount')}{' '}
          <Link to="/login" className="font-bold transition text-[#4F46E5]">
            {t('auth.signIn')}
          </Link>
        </p>
      </div>
    </div>
  );
}
