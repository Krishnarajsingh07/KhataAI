import { Apple, Eye, EyeOff, KeyRound, Loader2, Smartphone, User, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import { useTranslation } from '../i18n/language-context';
import { validateLoginForm } from '../utils/validators';

const RUST = '#A23E22';
const INK = '#1F2A30';

// ─── Logo ──────────────────────────────────────────────────────────────────

function KhataLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg width="38" height="42" viewBox="0 0 38 42" aria-hidden="true">
        <path d="M2 7h9v34H2z" fill={INK} />
        <path d="M13 24l8-7 15 24H25z" fill={INK} />
        <path d="M11 27L28 8l-5-3 14-4-1 15-4-4-17 21z" fill="#2E9E5B" />
      </svg>
      <span className="text-[30px] font-semibold tracking-tight" style={{ color: INK }}>Khata AI</span>
    </div>
  );
}

function GoogleIcon() {
  return (
      <svg width="18" height="18" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" fill="#FFC107"/>
                <path d="M6.306 14.691l6.571 4.819C14.655 15.108 19.001 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" fill="#FF3D00"/>
                <path d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0124 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" fill="#4CAF50"/>
                <path d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 01-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" fill="#1976D2"/>
              </svg>
  );
}

// ─── OTP Modal ─────────────────────────────────────────────────────────────

function OTPModal({ phone, onClose }) {
  const { t } = useTranslation();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState(28);
  const refs = useRef([]);
  const canResend = countdown <= 0;

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleChange = (i, val) => {
    if (!/^\d*$/.test(val)) return;
    const next = [...otp];
    next[i] = val.slice(-1);
    setOtp(next);
    if (val && i < 5) refs.current[i + 1]?.focus();
  };

  const handleKeyDown = (i, e) => {
    if (e.key === 'Backspace' && !otp[i] && i > 0) refs.current[i - 1]?.focus();
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const next = [...otp];
    pasted.split('').forEach((ch, i) => { next[i] = ch; });
    setOtp(next);
    refs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleResend = () => {
    setCountdown(28);
    setOtp(['', '', '', '', '', '']);
    refs.current[0]?.focus();
  };

  const filled = otp.filter(Boolean).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(15,40,40,0.35)', backdropFilter: 'blur(6px)' }}>
      <div className="relative w-full max-w-[456px] rounded-2xl border border-white/70 shadow-2xl px-8 py-8"
        style={{ background: 'rgba(232,236,236,0.94)' }}>
        <button type="button" onClick={onClose} aria-label={t('common.close')}
          className="absolute top-5 right-5" style={{ color: INK }}>
          <X size={24} />
        </button>

        {/* Shield */}
        <div className="flex justify-center mb-7">
          <svg width="96" height="120" viewBox="0 0 96 120" aria-hidden="true" className="drop-shadow-lg">
            <path d="M48 2L92 18v40c0 30-20 50-44 60C24 108 4 88 4 58V18z" fill="#C9AD6E" />
            <path d="M48 11l36 13v34c0 25-16 41-36 50-20-9-36-25-36-50V24z" fill="#0F6B55" />
            <path d="M37 56V46a11 11 0 0122 0v10" fill="none" stroke="#E6CF94" strokeWidth="6" />
            <rect x="30" y="54" width="36" height="30" rx="5" fill="#E6CF94" />
            <circle cx="48" cy="66" r="4" fill="#0F6B55" />
            <path d="M46 68h4v8h-4z" fill="#0F6B55" />
          </svg>
        </div>

        <h2 className="text-center text-[28px] font-semibold" style={{ color: '#14213D' }}>{t('auth.verifyNumber')}</h2>
        <p className="text-center text-[15px] mt-2" style={{ color: INK }}>
          {t('auth.otpSentTo', { phone: phone || '98765 XXXXX' })}{' '}
          <button type="button" onClick={onClose} className="underline" style={{ color: '#1D6FD1' }}>{t('common.edit')}</button>
        </p>

        <div className="flex justify-center gap-2.5 my-6">
          {otp.map((digit, i) => (
            <input
              key={i}
              ref={(el) => { refs.current[i] = el; }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              autoFocus={i === 0}
              aria-label={t('auth.digit', { n: i + 1 })}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              onPaste={handlePaste}
              className="w-[54px] h-[58px] min-w-0 text-center text-[28px] rounded-xl bg-white/80 border-2 border-gray-200 outline-none shadow-sm focus:border-emerald-600 focus:shadow-[0_0_12px_rgba(16,185,129,0.45)]"
              style={{ color: INK }}
            />
          ))}
        </div>

        <div className="text-center text-[15px] mb-7" style={{ color: INK }}>
          {canResend ? (
            <button type="button" onClick={handleResend} className="font-semibold underline">{t('auth.resendOtp')}</button>
          ) : (
            <p>{t('auth.resendOtpIn', { seconds: String(countdown).padStart(2, '0') })}</p>
          )}
        </div>

        <button type="button" disabled={filled < 6}
          className="w-full py-4 rounded-full text-[18px] font-medium shadow-lg disabled:cursor-not-allowed"
          style={{ background: 'linear-gradient(180deg, #0B6151, #06443A)', color: '#E9D8A6' }}>
          {t('auth.verifyContinue')}
        </button>
        <p className="text-center text-[12px] mt-3 text-gray-500">
          {t('auth.otpComingSoon')}
        </p>
      </div>
    </div>
  );
}

// ─── Illustrations ─────────────────────────────────────────────────────────

const CREAM = '#F3F1E4';
const SAGE = '#8FBF9A';
const LINE = '#111A1E';

function Art({ children }) {
  return (
    <svg viewBox="0 0 160 120" className="w-40 h-28 mx-auto" aria-hidden="true"
      stroke={LINE} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

const VoiceArt = () => (
  <Art>
    <path d="M12 112c2-26 14-36 36-36s34 10 36 36z" fill={CREAM} />
    <circle cx="48" cy="46" r="22" fill={CREAM} />
    <path d="M25 46c-4-26 22-40 46-24-6 12-24 14-38 10z" fill={LINE} />
    <path d="M50 58q8 5 13-2M78 42q7 9 0 18" fill="none" />
    <rect x="88" y="14" width="54" height="32" rx="6" fill={CREAM} />
    <path d="M98 25h34M98 35h22" />
    <rect x="108" y="58" width="16" height="30" rx="8" fill="#B9C0C2" />
    <path d="M102 76c0 20 28 20 28 0M116 92v18M104 111h24" fill="none" stroke={CREAM} />
  </Art>
);

const ReminderArt = () => (
  <Art>
    <rect x="52" y="6" width="56" height="108" rx="10" fill={CREAM} />
    <path d="M70 13h20" />
    <path d="M26 34h66v26H42l-14 10 3-10h-5z" fill="#3FAE63" />
    <path d="M52 43h30M52 51h20" stroke={CREAM} />
    <path d="M70 68h66v24h-6l3 10-15-10H70z" fill="#BFE3C5" />
    <circle cx="136" cy="22" r="17" fill="#3FAE63" />
    <path d="M129 22l5 5 10-11" fill="none" stroke={CREAM} />
  </Art>
);

const ReceiptArt = () => (
  <Art>
    <path d="M44 6l8 5 8-5 8 5 8-5 8 5 8-5v106H44z" fill={CREAM} />
    <path d="M56 34h24M54 48h32M54 60h32M54 72h22M54 92h32" />
    <text x="68" y="26" textAnchor="middle" fontSize="10" fontWeight="700" fill={LINE} stroke="none">RECEIPT</text>
    <path d="M20 62h20l-4 10c18 12 18 40-6 40S6 84 24 72z" fill={SAGE} />
    <text x="30" y="100" textAnchor="middle" fontSize="22" fontWeight="700" fill={LINE} stroke="none">₹</text>
    <path d="M102 112V92h10v20M118 112V80h10v32M134 112V68h10v44" fill={SAGE} />
    <path d="M100 74l18-18 8 8 22-24M136 40h12v12" fill="none" stroke={SAGE} />
  </Art>
);

const LanguageArt = () => (
  <Art>
    <path d="M30 14h56v50H56L42 76l3-12H30z" fill={CREAM} />
    <path d="M76 48h54v48h-14l3 14-18-14H76z" fill="#D9D6C8" />
    <g stroke="none" fill={LINE} fontWeight="700" textAnchor="middle">
      <text x="58" y="50" fontSize="32">अ</text>
      <text x="103" y="83" fontSize="30">Hi</text>
    </g>
    <g stroke="none" fill={CREAM} opacity="0.7" fontSize="18">
      <text x="106" y="30">नमस्ते</text>
      <text x="20" y="104">खाता</text>
    </g>
  </Art>
);

// ─── Right Brand Panel ─────────────────────────────────────────────────────

const FEATURES = [
  { art: VoiceArt, t1: 'auth.featureVoice1', t2: 'auth.featureVoice2' },
  { art: ReminderArt, t1: 'auth.featureReminder1', t2: 'auth.featureReminder2' },
  { art: ReceiptArt, t1: 'auth.featureReceipt1', t2: 'auth.featureReceipt2' },
  { art: LanguageArt, t1: 'auth.featureLanguage1', t2: 'auth.featureLanguage2' },
];

function BrandPanel() {
  const { t } = useTranslation();
  return (
    <div className="hidden lg:flex lg:w-1/2 flex-col items-center justify-center p-10" style={{ background: '#2A343B' }}>
      <div className="grid grid-cols-2 gap-4 w-full max-w-[436px]">
        {FEATURES.map(({ art: Illustration, t1, t2 }) => (
          <div key={t1} className="rounded-lg border border-white/10 flex flex-col justify-between gap-6 px-4 pt-6 pb-5"
            style={{ background: '#39434A', minHeight: 218 }}>
            <Illustration />
            <p className="text-white text-[17px] font-medium leading-snug">
              {t(t1)}<br />{t(t2)}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-9 text-white text-[19px]">{t('auth.brandTagline')}</p>
    </div>
  );
}

// ─── Main LoginPage ────────────────────────────────────────────────────────

export default function LoginPage() {
  const { login } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/dashboard';

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showOTP, setShowOTP] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    if (serverError) setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const fieldErrors = validateLoginForm(form, t);
    if (Object.keys(fieldErrors).length) { setErrors(fieldErrors); return; }
    setLoading(true);
    setServerError('');
    try {
      await login(form.email.trim(), form.password);
      navigate(from, { replace: true });
    } catch (err) {
      const status = err.response?.status;
      if (status === 401) setServerError(t('auth.serverIncorrect'));
      else if (status === 503) setServerError(t('auth.serverUnavailable'));
      else setServerError(err.response?.data?.message || t('auth.serverLoginFailed'));
    } finally {
      setLoading(false);
    }
  };

  const fieldClass = (hasError) =>
    `flex items-center gap-2.5 h-10 px-3 rounded-md border transition focus-within:border-[#A23E22] focus-within:bg-[#FBEFEA] focus-within:ring-2 focus-within:ring-[#A23E22]/30 ${
      hasError ? 'border-red-400 bg-red-50' : 'border-gray-300 bg-white'
    }`;
  const inputClass = 'flex-1 min-w-0 bg-transparent outline-none text-[14px] placeholder-gray-500';
  const socialClass = 'w-full h-10 flex items-center justify-center gap-2 rounded-md border border-gray-300 bg-white text-[14px] font-medium text-gray-900 hover:border-gray-900';

  return (
    <div className="min-h-screen flex" style={{ background: '#F7F7F0' }}>
      {/* ── LEFT: Form ── */}
      <div className="flex-1 flex items-center justify-center px-6 py-8">
        <div className="w-full max-w-[340px]">
          <KhataLogo />
          <h1 className="text-[30px] font-bold mt-7 mb-5" style={{ color: INK }}>{t('auth.welcomeBack')}</h1>

          <div className="bg-white border border-gray-200 rounded-lg p-5">
            {serverError && (
              <div role="alert" className="mb-3 px-3 py-2 rounded-md border border-red-200 bg-red-50 text-[13px] text-red-600">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-3">
              <div>
                <div className={fieldClass(errors.email)}>
                  <User size={18} color={RUST} />
                  <input id="email" name="email" type="text" autoComplete="email" autoFocus
                    value={form.email} onChange={handleChange}
                    placeholder={t('auth.mobileOrEmail')} className={inputClass} />
                </div>
                {errors.email && <p className="mt-1 text-[12px] text-red-600">{errors.email}</p>}
              </div>

              <div>
                <div className={fieldClass(errors.password)}>
                  <KeyRound size={18} color={INK} />
                  <input id="password" name="password" type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password" value={form.password} onChange={handleChange}
                    placeholder={t('auth.passwordPlaceholder')} className={inputClass} />
                  <button type="button" tabIndex={-1} onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}>
                    {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                  </button>
                </div>
                {errors.password && <p className="mt-1 text-[12px] text-red-600">{errors.password}</p>}
              </div>

              <div className="flex justify-end">
                <button type="button" className="text-[14px] text-gray-900">{t('auth.forgotPassword')}</button>
              </div>

              <button type="submit" disabled={loading}
                className="w-full h-10 flex items-center justify-center gap-2 rounded-md text-white text-[14px] font-medium disabled:opacity-60"
                style={{ background: RUST }}>
                {loading && <Loader2 size={16} className="animate-spin" />}
                {loading ? t('auth.signingIn') : t('auth.signIn')}
              </button>
            </form>

            <div className="flex items-center gap-3 my-4">
              <div className="flex-1 h-px bg-gray-200" />
              <span className="text-[14px] text-gray-600">{t('auth.orContinueWith')}</span>
              <div className="flex-1 h-px bg-gray-200" />
            </div>

            <div className="space-y-2.5">
              {/* Google and Apple are not connected to the backend yet */}
              <button type="button" title={t('common.comingSoon')} className={socialClass}>
                <GoogleIcon /> {t('auth.continueWithGoogle')}
              </button>
              <button type="button" title={t('common.comingSoon')} className={socialClass}>
                <Apple size={17} /> {t('auth.signInWithApple')}
              </button>
              <button type="button" onClick={() => setShowOTP(true)} className={socialClass}>
                <Smartphone size={17} /> {t('auth.loginViaOtp')}
              </button>
            </div>

            <p className="text-center text-[14px] text-gray-600 mt-4">
              {t('auth.noAccount')}{' '}
              <Link to="/register" className="font-semibold text-gray-900">{t('auth.signUp')}</Link>
            </p>
          </div>
        </div>
      </div>

      <BrandPanel />

      {showOTP && (
        <OTPModal
          phone={/^\d{10}$/.test(form.email) ? form.email : null}
          onClose={() => setShowOTP(false)}
        />
      )}
    </div>
  );
}
