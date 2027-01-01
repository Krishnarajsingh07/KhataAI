import { Eye, EyeOff, KeyRound, Loader2, Mail, Smartphone, User, X } from 'lucide-react';
import { useTranslation } from '../i18n/language-context';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import { GoogleLogin } from '@react-oauth/google';
import authService from '../services/authService';
import { normalizeIndianPhone, validateLoginForm, validatePhone } from '../utils/validators';

const INK = '#1E1B4B';

// ─── Brand mark ────────────────────────────────────────────────────────────

function KhataLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg width="40" height="44" viewBox="0 0 38 42" aria-hidden="true">
        <path d="M2 7h9v34H2z" fill={INK} />
        <path d="M13 24l8-7 15 24H25z" fill={INK} />
        <path d="M11 27L28 8l-5-3 14-4-1 15-4-4-17 21z" fill="#4F46E5" />
      </svg>
      <span className="text-[30px] font-semibold tracking-tight" style={{ color: INK }}>
        KhataAI
      </span>
    </div>
  );
}

// Gold variant of the mark, used on the red khata book cover / inside page.
function KhataMarkGold({ size = 56 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 38 42" aria-hidden="true">
      <path d="M2 7h9v34H2z" fill="#F5E7BE" />
      <path d="M13 24l8-7 15 24H25z" fill="#F5E7BE" />
      <path d="M11 27L28 8l-5-3 14-4-1 15-4-4-17 21z" fill="#EBCB86" />
    </svg>
  );
}

// ─── OTP Modal ─────────────────────────────────────────────────────────────

function getOtpErrorMessage(err, t, fallbackKey) {
  const status = err?.response?.status;
  const code = err?.response?.data?.code;
  if (!err?.response) return t('auth.serverUnavailable');
  if (code === 'OTP_NOT_CONFIGURED' || status === 501 || status === 503 || (status === 404 && !code)) {
    return t('auth.otpServiceUnavailable');
  }
  return err.response?.data?.message || t(fallbackKey);
}

function OtpModalShell({ onClose, closeLabel, badge, children }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(30, 27, 75, 0.45)', backdropFilter: 'blur(6px)' }}
    >
      <div
        className="relative w-full max-w-[456px] rounded-[18px] border border-[#C7D2FE] shadow-[0_14px_24px_rgba(49,46,129,0.18)] p-6 sm:p-8"
        style={{ background: '#FFFFFF', color: INK }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="absolute top-4 right-4 rounded-full p-1 transition hover:bg-[#EEF2FF] text-[#1E1B4B]"
        >
          <X size={22} />
        </button>

        <div className="flex justify-center mb-6">
          <svg width="92" height="114" viewBox="0 0 96 120" aria-hidden="true" className="drop-shadow-lg">
            <path d="M48 2L92 18v40c0 30-20 50-44 60C24 108 4 88 4 58V18z" fill="#C7D2FE" />
            <path d="M48 11l36 13v34c0 25-16 41-36 50-20-9-36-25-36-50V24z" fill="#4F46E5" />
            {badge === 'phone' ? (
              <>
                <rect x="33" y="34" width="30" height="50" rx="6" fill="#EEF2FF" />
                <rect x="37" y="40" width="22" height="33" rx="2" fill="#4F46E5" />
                <circle cx="48" cy="78.5" r="2.2" fill="#4F46E5" />
                <path d="M43 57l3.5 3.5 7-7" fill="none" stroke="#EEF2FF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
              </>
            ) : (
              <>
                <path d="M37 56V46a11 11 0 0122 0v10" fill="none" stroke="#EEF2FF" strokeWidth="6" />
                <rect x="30" y="54" width="36" height="30" rx="5" fill="#EEF2FF" />
                <circle cx="48" cy="66" r="4" fill="#4F46E5" />
                <path d="M46 68h4v8h-4z" fill="#4F46E5" />
              </>
            )}
          </svg>
        </div>

        {children}
      </div>
    </div>
  );
}

function MobileNumberModal({ phone, onChangePhone, onSuccess, onClose }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [apiError, setApiError] = useState('');

  const handleInputChange = (e) => {
    let digits = e.target.value.replace(/\D/g, '');
    if (digits.length > 10 && digits.startsWith('91')) {
      digits = digits.slice(2);
    }
    digits = digits.slice(0, 10);
    onChangePhone(digits);
    if (fieldError) setFieldError('');
    if (apiError) setApiError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const normalized = normalizeIndianPhone(phone);
    if (!normalized) {
      setFieldError(t('validation.phoneRequired'));
      return;
    }
    if (!validatePhone(normalized)) {
      setFieldError(t('validation.phoneInvalid'));
      return;
    }

    setLoading(true);
    setFieldError('');
    setApiError('');
    try {
      const res = await authService.requestOtp(normalized);
      if (res?.data?.success === false) {
        setApiError(res.data.message || t('auth.otpRequestFailed'));
        return;
      }
      onChangePhone(normalized);
      onSuccess(normalized, res?.data?.cooldownSeconds);
    } catch (err) {
      setApiError(getOtpErrorMessage(err, t, 'auth.otpRequestFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <OtpModalShell onClose={onClose} closeLabel={t('common.close')} badge="phone">
      <h2 className="text-center text-[26px] font-semibold mb-2">{t('auth.enterMobileTitle')}</h2>
      <p className="text-center text-[14px] mb-6 leading-relaxed" style={{ color: 'var(--muted)' }}>
        {t('auth.enterMobileSubtitle')}
      </p>

      {apiError && (
        <div role="alert" className="mt-4 px-4 py-3 rounded-xl border border-red-200 bg-[#FEF2F2] text-[13px] text-[#B91C1C] font-medium">
          {apiError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-4">
        <label htmlFor="otp-mobile-phone" className="block text-[13px] font-medium mb-2">
          {t('auth.mobileNumber')}
        </label>
        <div className="flex items-center rounded-xl bg-[#FFFFFF] border-2 border-[#C7D2FE] focus-within:border-[#4F46E5] shadow-sm transition-all">
          <span className="flex items-center gap-1.5 px-3 py-3 text-[15px] font-semibold border-r border-[#C7D2FE] select-none bg-[#EEF2FF] rounded-l-[10px] text-[#1E1B4B]">
            <span aria-hidden="true">IN</span>
            <span>+91</span>
          </span>
          <input
            id="otp-mobile-phone"
            name="otpPhone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            autoFocus
            maxLength={10}
            value={phone}
            onChange={handleInputChange}
            placeholder={t('auth.mobileInputPlaceholder')}
            aria-invalid={Boolean(fieldError)}
            className="flex-1 min-w-0 px-3 py-3 bg-transparent outline-none text-[15px] tracking-wider placeholder:text-[#55557A]"
            style={{ color: INK }}
          />
        </div>
        {fieldError && <p className="mt-1.5 text-[12px] font-medium text-[#B91C1C]">{fieldError}</p>}

        <button
          type="submit"
          disabled={loading}
          className="mt-6 w-full btn-3d py-3 text-[16px] font-medium flex items-center justify-center gap-2"
        >
          {loading && <Loader2 size={18} className="animate-spin" />}
          {loading ? t('auth.sendingOtp') : t('auth.getOtp')}
        </button>

        <p className="text-center text-[12px] mt-3.5" style={{ color: 'var(--muted)' }}>
          {t('auth.otpSendHelper')}
        </p>
      </form>
    </OtpModalShell>
  );
}

function OTPModal({ phone, initialCooldown = 30, onEditNumber, onVerified, onClose }) {
  const { t } = useTranslation();
  const { verifyOtp } = useAuth();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState(initialCooldown);
  const [resending, setResending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [apiError, setApiError] = useState('');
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
    if (apiError) setApiError('');
    if (val && i < 5) refs.current[i + 1]?.focus();
  };

  const handleKeyDown = (i, e) => {
    if (e.key === 'Backspace' && !otp[i] && i > 0) refs.current[i - 1]?.focus();
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((ch, i) => { next[i] = ch; });
    setOtp(next);
    if (apiError) setApiError('');
    refs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleResend = async () => {
    if (!canResend || resending) return;
    setResending(true);
    setApiError('');
    try {
      const res = await authService.requestOtp(phone);
      if (res?.data?.success === false) {
        setApiError(res.data.message || t('auth.otpRequestFailed'));
        return;
      }
      setCountdown(res?.data?.cooldownSeconds || initialCooldown || 30);
      setOtp(['', '', '', '', '', '']);
      refs.current[0]?.focus();
    } catch (err) {
      if (err?.response?.data?.retryAfterSeconds) {
        setCountdown(err.response.data.retryAfterSeconds);
      }
      setApiError(getOtpErrorMessage(err, t, 'auth.otpRequestFailed'));
    } finally {
      setResending(false);
    }
  };

  const filled = otp.filter(Boolean).length;

  const handleVerify = async () => {
    if (filled < 6 || verifying) return;
    setVerifying(true);
    setApiError('');
    try {
      const res = await verifyOtp(phone, otp.join(''));
      if (res?.success === false) {
        setApiError(res.message || t('auth.otpVerifyFailed'));
        return;
      }
      onVerified();
    } catch (err) {
      setApiError(getOtpErrorMessage(err, t, 'auth.otpVerifyFailed'));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <OtpModalShell onClose={onClose} closeLabel={t('common.close')} badge="lock">
      <h2 className="text-center text-[28px] font-semibold mb-2">{t('auth.verifyNumber')}</h2>
      <p className="text-center text-[15px] mt-2 mb-6" style={{ color: INK }}>
        {t('auth.otpSentTo', { phone })}{' '}
        <button
          type="button"
          onClick={onEditNumber}
          className="font-medium underline text-[#4F46E5]"
        >
          {t('auth.editNumber')}
        </button>
      </p>

      {apiError && (
        <div role="alert" className="mt-4 px-4 py-3 rounded-xl border border-red-200 bg-[#FEF2F2] text-[13px] text-[#B91C1C] font-medium">
          {apiError}
        </div>
      )}

      <div className="flex justify-center gap-2 mb-6">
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
            className="w-[54px] h-[58px] min-w-0 text-center text-[28px] rounded-xl bg-[#FFFFFF] border-2 border-[#C7D2FE] outline-none shadow-sm focus:border-[#4F46E5]"
            style={{ color: INK }}
          />
        ))}
      </div>

      <div className="text-center text-[15px] mb-7" style={{ color: INK }}>
        {canResend ? (
          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="font-semibold underline text-[#4F46E5] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {resending ? t('auth.sendingOtp') : t('auth.resendOtp')}
          </button>
        ) : (
          <p>{t('auth.resendOtpIn', { seconds: String(countdown).padStart(2, '0') })}</p>
        )}
      </div>

      <button
        type="button"
        onClick={handleVerify}
        disabled={filled < 6 || verifying}
        className="w-full btn-3d py-3 text-[16px] font-medium flex items-center justify-center gap-2"
      >
        {verifying && <Loader2 size={18} className="animate-spin" />}
        {verifying ? t('auth.verifyingOtp') : t('auth.verifyContinue')}
      </button>
    </OtpModalShell>
  );
}

// ─── Feature illustrations (3D-style SVG) ──────────────────────────────────

const VoiceArt = () => (
  <svg viewBox="0 0 200 150" className="w-full h-full" aria-hidden="true">
    <defs>
      <linearGradient id="v-skin" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFE0B2" />
        <stop offset="1" stopColor="#F5B37A" />
      </linearGradient>
      <linearGradient id="v-shirt" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#38BDF8" />
        <stop offset="1" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="v-mic" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#E2E8F0" />
        <stop offset="1" stopColor="#94A3B8" />
      </linearGradient>
    </defs>
    <ellipse cx="72" cy="133" rx="42" ry="10" fill="#000" opacity="0.18" />
    <path d="M40 132c2-28 14-40 32-40s30 12 32 40z" fill="url(#v-shirt)" />
    <circle cx="72" cy="58" r="24" fill="url(#v-skin)" />
    <path d="M50 54c-2-22 20-32 40-18-6 10-22 12-34 8z" fill="#1F2937" />
    <circle cx="64" cy="58" r="2.6" fill="#1F2937" />
    <circle cx="80" cy="58" r="2.6" fill="#1F2937" />
    <path d="M66 68q6 4 12 0" stroke="#B45309" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <rect x="100" y="82" width="12" height="26" rx="6" fill="url(#v-mic)" />
    <path d="M92 98c0 12 28 12 28 0" stroke="#CBD5E1" strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M106 110v10M96 120h20" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
    <rect x="118" y="14" width="68" height="42" rx="14" fill="#FFFFFF" opacity="0.95" />
    <path d="M134 56l-6 12 14-8z" fill="#FFFFFF" opacity="0.95" />
    <g fill="#38BDF8" opacity="0.85">
      <circle cx="136" cy="26" r="3" />
      <circle cx="150" cy="26" r="3" />
      <circle cx="164" cy="26" r="3" />
    </g>
    <rect x="134" y="38" width="34" height="5" rx="2.5" fill="#CBD5E1" />
  </svg>
);

const ReminderArt = () => (
  <svg viewBox="0 0 200 150" className="w-full h-full" aria-hidden="true">
    <defs>
      <linearGradient id="r-phone" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#334155" />
        <stop offset="1" stopColor="#0F172A" />
      </linearGradient>
      <linearGradient id="r-green" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#4ADE80" />
        <stop offset="1" stopColor="#16A34A" />
      </linearGradient>
    </defs>
    <ellipse cx="100" cy="140" rx="46" ry="9" fill="#000" opacity="0.18" />
    <rect x="58" y="8" width="84" height="128" rx="16" fill="url(#r-phone)" />
    <rect x="66" y="20" width="68" height="100" rx="8" fill="#0B1220" />
    <rect x="88" y="124" width="24" height="4" rx="2" fill="#64748B" />
    <path d="M74 34h44a8 8 0 0 1 8 8v14a8 8 0 0 1-8 8H86l-10 9v-9h-2a8 8 0 0 1-8-8V42a8 8 0 0 1 8-8z" fill="url(#r-green)" />
    <rect x="80" y="44" width="34" height="4" rx="2" fill="#FFFFFF" opacity="0.9" />
    <rect x="80" y="52" width="22" height="4" rx="2" fill="#FFFFFF" opacity="0.7" />
    <rect x="80" y="78" width="48" height="26" rx="8" fill="#E2E8F0" />
    <rect x="86" y="86" width="30" height="4" rx="2" fill="#94A3B8" />
    <rect x="86" y="94" width="20" height="4" rx="2" fill="#CBD5E1" />
    <circle cx="146" cy="52" r="16" fill="url(#r-green)" />
    <path d="M139 52l5 5 10-11" stroke="#FFFFFF" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ReceiptArt = () => (
  <svg viewBox="0 0 200 150" className="w-full h-full" aria-hidden="true">
    <defs>
      <linearGradient id="rc-paper" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#E7ECF3" />
      </linearGradient>
      <linearGradient id="rc-up" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stopColor="#34D399" />
        <stop offset="1" stopColor="#059669" />
      </linearGradient>
    </defs>
    <ellipse cx="98" cy="141" rx="54" ry="9" fill="#000" opacity="0.18" />
    <rect x="96" y="62" width="14" height="62" rx="4" fill="url(#rc-up)" />
    <rect x="116" y="44" width="14" height="80" rx="4" fill="url(#rc-up)" />
    <rect x="136" y="26" width="14" height="98" rx="4" fill="url(#rc-up)" />
    <path d="M100 56l24-22 22-16" stroke="#FBBF24" strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M140 16h12v12" stroke="#FBBF24" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M28 16h64v112l-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5z" fill="url(#rc-paper)" />
    <text x="60" y="46" textAnchor="middle" fontSize="20" fontWeight="700" fill="#0F172A">₹</text>
    <rect x="40" y="58" width="40" height="4" rx="2" fill="#CBD5E1" />
    <rect x="40" y="68" width="30" height="4" rx="2" fill="#CBD5E1" />
    <rect x="40" y="78" width="36" height="4" rx="2" fill="#CBD5E1" />
    <rect x="40" y="94" width="40" height="6" rx="3" fill="#0F172A" opacity="0.75" />
  </svg>
);

const LanguageArt = () => (
  <svg viewBox="0 0 200 150" className="w-full h-full" aria-hidden="true">
    <defs>
      <linearGradient id="lg-a" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#60A5FA" />
        <stop offset="1" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="lg-b" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#E2E8F0" />
      </linearGradient>
    </defs>
    <ellipse cx="100" cy="141" rx="52" ry="9" fill="#000" opacity="0.18" />
    <path d="M30 20h84a10 10 0 0 1 10 10v40a10 10 0 0 1-10 10H66l-16 14 4-14H30a10 10 0 0 1-10-10V30a10 10 0 0 1 10-10z" fill="url(#lg-a)" />
    <text x="66" y="62" textAnchor="middle" fontSize="34" fontWeight="700" fill="#FFFFFF">अ</text>
    <path d="M110 74h56a10 10 0 0 1 10 10v28a10 10 0 0 1-10 10h-8l4 12-16-12h-36a10 10 0 0 1-10-10V84a10 10 0 0 1 10-10z" fill="url(#lg-b)" />
    <text x="138" y="108" textAnchor="middle" fontSize="26" fontWeight="700" fill="#2563EB">Hi</text>
  </svg>
);

const FEATURES = [
  { art: VoiceArt, t1: 'auth.featureVoice1', t2: 'auth.featureVoice2' },
  { art: ReminderArt, t1: 'auth.featureReminder1', t2: 'auth.featureReminder2' },
  { art: ReceiptArt, t1: 'auth.featureReceipt1', t2: 'auth.featureReceipt2' },
  { art: LanguageArt, t1: 'auth.featureLanguage1', t2: 'auth.featureLanguage2' },
];

// ─── Red Khata book opening animation (shown after successful auth) ─────────

function KhataBookOverlay({ onDone }) {
  const { t } = useTranslation();
  const [reduced] = useState(() => (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches === true
  ));
  const [exiting, setExiting] = useState(false);
  const doneRef = useRef(false);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  }, [onDone]);

  useEffect(() => {
    const total = reduced ? 900 : 2450;
    const navTimer = setTimeout(finish, total);
    const exitTimer = reduced ? null : setTimeout(() => setExiting(true), total - 420);
    return () => {
      clearTimeout(navTimer);
      if (exitTimer) clearTimeout(exitTimer);
    };
  }, [reduced, finish]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center${exiting ? ' opacity-0 transition-opacity duration-400' : ''}`}
      data-reduced={reduced ? 'true' : 'false'}
      role="status"
      aria-live="polite"
      aria-label={t('auth.khataReady')}
      style={{ background: 'radial-gradient(120% 120% at 50% 38%, #1A1B49 0%, #0A0B22 58%, #04050E 100%)' }}
    >
      <div className="khata-scene">
        <div className="khata-glow" />
        <div className="khata-book">
          <div className="khata-pages">
            <div className="khata-page-inner">
              <KhataMarkGold size={52} />
              <p className="text-[16px] font-semibold mt-4">{t('auth.khataReady')}</p>
            </div>
          </div>
          <div className="khata-cover">
            <div className="khata-cover-face khata-cover-front">
              <KhataMarkGold size={62} />
              <span className="khata-cover-title">KhataAI</span>
            </div>
            <div className="khata-cover-face khata-cover-back" />
          </div>
        </div>
      </div>

      <div className="mt-8">
        <h2 className="text-[26px] font-bold text-[#FFFFFF]">{t('auth.khataWelcomeTitle')}</h2>
        <p className="mt-1.5 text-[15px] text-[#CBD5E1]">{t('auth.khataReady')}</p>
      </div>
    </div>
  );
}

// ─── Main LoginPage ────────────────────────────────────────────────────────

export default function LoginPage() {
  const { t, lang, setLang } = useTranslation();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/dashboard';

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [otpStep, setOtpStep] = useState(null); // null | 'phone' (legacy, disabled) | 'whatsapp' | 'email'
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(30);
  const [showBook, setShowBook] = useState(false);
  const targetRef = useRef(from);

  const handleBookDone = useCallback(() => {
    navigate(targetRef.current, { replace: true });
  }, [navigate]);

  const startBookTransition = useCallback((target) => {
    setShowBook((already) => {
      if (already) return already;
      targetRef.current = target;
      return true;
    });
  }, []);

  const handleGoogleSuccess = async (response) => {
    console.log('VITE_GOOGLE_CLIENT_ID:', import.meta.env.VITE_GOOGLE_CLIENT_ID);
    if (!response.credential) return;
    setLoading(true);
    setServerError('');
    try {
      const res = await authService.googleLogin(response.credential);
      if (res.data?.token) {
        localStorage.setItem('token', res.data.token);
        startBookTransition(from);
      }
    } catch (err) {
      const status = err.response?.status;
      const code = err.response?.data?.code;
      if (code === 'GOOGLE_NOT_CONFIGURED' || status === 501) 
        setServerError('Google sign-in is not configured on the server yet.');
      else if (code === 'MISSING_CREDENTIAL') 
        setServerError('Google credential is missing.');
      else if (code === 'INVALID_GOOGLE_TOKEN' || status === 401)
        setServerError('Invalid or expired Google token. Please try again.');
      else if (code === 'EMAIL_NOT_VERIFIED')
        setServerError('Google email is not verified.');
      else 
        setServerError(err.response?.data?.message || 'Google sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleError = () => {
    setServerError('Google sign-in failed. Please try again.');
  };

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
    if (showBook) return;
    setLoading(true);
    setServerError('');
    try {
      await login(form.email.trim(), form.password);
      startBookTransition(from);
    } catch (err) {
      const status = err.response?.status;
      if (status === 401) setServerError(t('auth.serverIncorrect'));
      else if (status === 503) setServerError(t('auth.serverUnavailable'));
      else setServerError(err.response?.data?.message || t('auth.serverLoginFailed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full lg:flex bg-[#FFFFFF] text-[#1E1B4B] overflow-x-hidden">
      {/* Language toggle (top right) */}
      <div className="fixed top-4 right-4 z-40 flex gap-2">
        <button
          type="button"
          onClick={() => setLang('en')}
          aria-pressed={lang === 'en'}
          className={`px-3 py-2 rounded-lg text-sm font-medium transition border ${lang === 'en' ? 'border-[#5946D2] bg-[#5946D2] text-white shadow-sm' : 'border-[#C7D2FE] bg-[#F8F9FE] text-[#211D50] shadow-sm'}`}
        >
          EN
        </button>
        <button
          type="button"
          onClick={() => setLang('hi')}
          aria-pressed={lang === 'hi'}
          className={`px-3 py-2 rounded-lg text-sm font-medium transition border ${lang === 'hi' ? 'border-[#5946D2] bg-[#5946D2] text-white shadow-sm' : 'border-[#C7D2FE] bg-[#F8F9FE] text-[#211D50] shadow-sm'}`}
        >
          हिंदी
        </button>
      </div>

      {/* ── LEFT: login panel ── */}
      <div className="flex-1 flex items-center justify-center px-5 py-6 sm:px-8 lg:px-12">
        <div className="w-full max-w-[420px]">
          <div className="flex justify-center lg:justify-start mb-2">
            <KhataLogo />
          </div>

          <h1 className="text-center lg:text-left text-[32px] font-extrabold mt-6 mb-2">{t('auth.loginTitle')}</h1>
          <p className="text-center lg:text-left text-[14px] mb-8" style={{ color: 'var(--muted)' }}>
            {t('auth.loginSubtitle')}
          </p>

          <div className="card-3d p-6 sm:p-7 rounded-[18px]" style={{ background: '#FFFFFF', border: '1px solid #C7D2FE', boxShadow: '0 4px 20px rgba(33,29,80,0.08)' }}>
            {serverError && (
              <div role="alert" className="mb-4 px-4 py-3 rounded-xl border border-red-200 bg-[#FEF2F2] text-[13px] text-[#B91C1C] font-medium">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="email" className="sr-only">{t('auth.mobileOrEmail')}</label>
                <div className="flex items-center gap-2 px-3 h-[52px] bg-[#FFFFFF] border border-[#C7D2FE] rounded-[10px] outline-none transition-all focus-within:border-[#5946D2] focus-within:ring-1 focus-within:ring-[#5946D2]/20">
                  <User size={18} className="shrink-0 text-[#4F46E5]" />
                  <input
                    id="email"
                    name="email"
                    type="text"
                    autoComplete="email"
                    autoFocus
                    value={form.email}
                    onChange={handleChange}
                    placeholder={t('auth.mobileOrEmail')}
                    className="flex-1 min-w-0 bg-transparent outline-none text-[15px] placeholder:text-[#55557A]"
                    style={{ color: INK }}
                  />
                </div>
                {errors.email && <p className="mt-1 text-[12px] font-medium text-[#B91C1C]">{errors.email}</p>}
              </div>

              <div>
                <label htmlFor="password" className="sr-only">{t('auth.passwordPlaceholder')}</label>
                <div className="relative flex items-center gap-2 px-3 h-[52px] bg-[#FFFFFF] border border-[#C7D2FE] rounded-[10px] outline-none transition-all focus-within:border-[#5946D2] focus-within:ring-1 focus-within:ring-[#5946D2]/20">
                  <KeyRound size={18} className="shrink-0 text-[#1E1B4B]" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={form.password}
                    onChange={handleChange}
                    placeholder={t('auth.passwordPlaceholder')}
                    className="flex-1 min-w-0 bg-transparent outline-none text-[15px] placeholder:text-[#55557A]"
                    style={{ color: INK }}
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    className="shrink-0 text-[#55557A] transition hover:text-[#5946D2]"
                  >
                    {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                  </button>
                </div>
                {errors.password && <p className="mt-1 text-[12px] font-medium text-[#B91C1C]">{errors.password}</p>}
              </div>

              <div className="flex justify-end">
                <button type="button" className="text-[13px] font-semibold text-[#5946D2] hover:text-[#4936BD]">
                  {t('auth.forgotPassword')}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-3d w-full h-[52px] flex items-center justify-center gap-2 text-[16px] font-semibold disabled:opacity-60 disabled:cursor-not-allowed" style={{ background: '#5946D2', color: '#FFFFFF' }}
              >
                {loading && <Loader2 size={18} className="animate-spin" />}
                {loading ? t('auth.signingIn') : t('auth.signIn')}
              </button>
            </form>

            <div className="flex items-center gap-3 my-6">
              <div className="flex-1 h-[1px] bg-[#C7D2FE]" />
              <span className="text-[13px]" style={{ color: 'var(--muted)' }}>{t('auth.orContinueWith')}</span>
              <div className="flex-1 h-[1px] bg-[#C7D2FE]" />
            </div>

            {/* Google Sign-In */}
            <div className="flex justify-center w-full">
              {import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                  useOneTap
                  theme="outline"
                  shape="rectangular"
                  width="100%"
                  text="continue_with"
                />
              ) : (
                <p className="text-center text-[13px] text-[#B91C1C] font-medium py-2">
                  Google login is not configured on the frontend.
                </p>
              )}
            </div>

            {/* ── OTP buttons (hidden per user request) ──
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => { setOtpStep('email'); }}
                className="w-full h-[50px] flex items-center justify-center gap-2 rounded-[10px] border border-[#C7D2FE] bg-[#FFFFFF] text-[14px] font-semibold text-[#1E1B4B] transition hover:bg-[#F8F9FE]"
              >
                <Mail size={17} style={{ color: '#5946D2' }} />
                {t('auth.loginViaEmailOtp')}
              </button>
            </div>
            ── */}

            {/* ── OLD phone-SMS OTP (commented out: backend SMS not configured, may be re-enabled) ──
            <button
              type="button"
              onClick={() => setOtpStep('phone')}
              className="w-full h-[50px] flex items-center justify-center gap-2 rounded-[10px] border border-[#5946D2] bg-[#FFFFFF] text-[14px] font-semibold text-[#5946D2] transition hover:bg-[#F8F9FE] hover:text-[#4936BD]"
            >
              <Smartphone size={17} style={{ color: '#5946D2' }} />
              {t('auth.loginViaOtp')}
            </button>
            ── */}

            <p className="text-center text-[14px] mt-6" style={{ color: 'var(--muted)' }}>
              {t('auth.noAccount')}{' '}
              <Link to="/register" className="font-semibold text-[#5946D2] hover:text-[#4936BD]">{t('auth.signUp')}</Link>
            </p>
          </div>
        </div>
      </div>

      {/* ── RIGHT: feature showcase ── */}
      <div className="hidden lg:flex lg:w-1/2 lg:max-w-[640px] flex-col items-center justify-center p-10 bg-[#FFFFFF]">
        <div className="grid grid-cols-2 gap-4 w-full max-w-[640px]">
          {FEATURES.map(({ art: Illustration, t1, t2 }, i) => (
            <div key={t1} className={`flex flex-col gap-2`}>
              <div className="h-[120px] w-full flex items-center justify-center bg-[#EEF2FF] rounded-[14px] p-3 border border-[#C7D2FE]">
                <Illustration />
              </div>
              <p className="text-[14px] font-semibold leading-snug" style={{ color: '#1E1B4B' }}>
                {t(t1)}<br />{t(t2)}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-10 text-[18px] font-medium" style={{ color: '#1E1B4B' }}>
          {t('auth.brandTagline')}
        </p>
      </div>

      {/* ── LEGACY phone-SMS OTP modals (commented out: SMS provider not configured.
            Kept so the feature can be re-enabled later without losing the code. ──
            {otpStep === 'phone' && (
              <MobileNumberModal
                phone={otpPhone}
                onChangePhone={setOtpPhone}
                onSuccess={(verifiedPhone, cooldownSeconds) => {
                  setOtpPhone(verifiedPhone);
                  if (cooldownSeconds) setOtpCooldown(cooldownSeconds);
                  setOtpStep('verify');
                }}
                onClose={() => setOtpStep(null)}
              />
            )}

            {otpStep === 'verify' && (
              <OTPModal
                phone={otpPhone}
                initialCooldown={otpCooldown}
                onEditNumber={() => setOtpStep('phone')}
                onVerified={() => {
                  setOtpStep(null);
                  startBookTransition(from);
                }}
                onClose={() => setOtpStep(null)}
              />
            )}
            ── */}

      {showBook && <KhataBookOverlay onDone={handleBookDone} />}
    </div>
  );
}
