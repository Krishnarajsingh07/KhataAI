import { Loader2, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from '../i18n/language-context';
import authService from '../services/authService';
import { validateEmail } from '../utils/validators';

const INK = '#1E1B4B';

function getOtpErrorMessage(err, t, fallbackKey) {
  const status = err?.response?.status;
  const code = err?.response?.data?.code;
  if (!err?.response) return t('auth.serverUnavailable') || 'Something went wrong, please retry';
  if (code === 'OTP_NOT_CONFIGURED' || code === 'OTP_NOT_CONFIGURED_EMAIL' || status === 501 || status === 503) {
    return t('auth.otpServiceUnavailable') || 'This login method is temporarily unavailable. Please use password login.';
  }
  if (code === 'INVALID_EMAIL') return err.response?.data?.message || 'Enter a valid email address.';
  if (code === 'INVALID_OTP' || code === 'INVALID_OTP_FORMAT') return err.response?.data?.message || t('auth.otpVerifyFailed') || 'Invalid OTP';
  if (code === 'TOO_MANY_ATTEMPTS') return err.response?.data?.message || 'Too many failed attempts. Please request a new OTP.';
  if (code === 'OTP_EXPIRED') return err.response?.data?.message || 'OTP has expired. Please request a new OTP.';
  return err.response?.data?.message || t(fallbackKey);
}

export default function EmailOtpLoginForm({ onSuccess }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [emailError, setEmailError] = useState('');
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState('email'); // 'email' | 'verify'
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleRequest = async (e) => {
    e.preventDefault();
    if (!validateEmail(email)) {
      setEmailError(t('validation.emailInvalid') || 'Enter a valid email address.');
      return;
    }
    setLoading(true);
    setEmailError('');
    setApiError('');
    try {
      const res = await authService.requestEmailOtp(email.trim());
      const data = res?.data;
      if (data?.success === false) {
        setApiError(getOtpErrorMessage({ response: { status: res?.status, data } }, t, 'auth.otpRequestFailed'));
        return;
      }
      setStep('verify');
      setCooldown(30);
    } catch (err) {
      setApiError(getOtpErrorMessage(err, t, 'auth.otpRequestFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setApiError(t('auth.otpVerifyFailed') || 'Invalid OTP');
      return;
    }
    setLoading(true);
    setApiError('');
    try {
      const res = await authService.verifyEmailOtp(email.trim(), code.trim());
      const data = res?.data;
      if (data?.success === false) {
        setApiError(getOtpErrorMessage({ response: { status: res?.status, data } }, t, 'auth.otpVerifyFailed'));
        return;
      }
      if (data?.token) {
        localStorage.setItem('token', data.token);
        onSuccess?.(data.user);
      }
    } catch (err) {
      setApiError(getOtpErrorMessage(err, t, 'auth.otpVerifyFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setApiError('');
    try {
      const res = await authService.requestEmailOtp(email.trim());
      const data = res?.data;
      if (data?.success === false) {
        setApiError(getOtpErrorMessage({ response: { status: res?.status, data } }, t, 'auth.otpRequestFailed'));
        return;
      }
      setCooldown(30);
      setCode('');
    } catch (err) {
      setApiError(getOtpErrorMessage(err, t, 'auth.otpRequestFailed'));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-4">
      {apiError && (
        <div role="alert" className="px-4 py-3 rounded-xl border border-red-200 bg-[#FEF2F2] text-[13px] text-[#B91C1C] font-medium">
          {apiError}
        </div>
      )}

      {step === 'email' && (
        <form onSubmit={handleRequest} noValidate className="space-y-4">
          <div>
            <label htmlFor="email-otp-email" className="block text-[13px] font-medium mb-2" style={{ color: INK }}>
              {t('auth.emailAddress') || 'Email Address'}
            </label>
            <div className="flex items-center gap-2 px-3 h-[52px] bg-[#FFFFFF] border border-[#C7D2FE] rounded-[10px] outline-none transition-all focus-within:border-[#5946D2] focus-within:ring-1 focus-within:ring-[#5946D2]/20">
              <Mail size={18} className="shrink-0 text-[#4F46E5]" />
              <input
                id="email-otp-email"
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (emailError) setEmailError(''); if (apiError) setApiError(''); }}
                placeholder={t('auth.emailAddress') || 'Email address'}
                className="flex-1 min-w-0 bg-transparent outline-none text-[15px] placeholder:text-[#55557A]"
                style={{ color: INK }}
              />
            </div>
            {emailError && <p className="mt-1 text-[12px] font-medium text-[#B91C1C]">{emailError}</p>}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-[50px] flex items-center justify-center gap-2 rounded-[10px] border border-[#5946D2] bg-[#FFFFFF] text-[14px] font-semibold text-[#5946D2] transition hover:bg-[#F8F9FE] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading && <Loader2 size={18} className="animate-spin" />}
            {loading ? (t('auth.sendingOtp') || 'Sending...') : (t('auth.sendCodeEmail') || 'Send code to email')}
          </button>
        </form>
      )}

      {step === 'verify' && (
        <form onSubmit={handleVerify} noValidate className="space-y-4">
          <div>
            <label htmlFor="email-otp-code" className="block text-[13px] font-medium mb-2" style={{ color: INK }}>
              {t('auth.enterCode') || 'Enter 6-digit code'}
            </label>
            <input
              id="email-otp-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={code}
              onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); if (apiError) setApiError(''); }}
              placeholder="000000"
              className="w-full h-[52px] px-3 text-center text-[24px] tracking-[0.5em] rounded-[10px] bg-[#FFFFFF] border border-[#C7D2FE] outline-none focus:border-[#5946D2]"
              style={{ color: INK }}
            />
          </div>

          <button
            type="submit"
            disabled={loading || code.length < 6}
            className="w-full h-[50px] flex items-center justify-center gap-2 rounded-[10px] bg-[#5946D2] text-[14px] font-semibold text-white transition hover:bg-[#4936BD] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading && <Loader2 size={18} className="animate-spin" />}
            {loading ? (t('auth.verifyingOtp') || 'Verifying...') : (t('auth.verifyContinue') || 'Verify')}
          </button>

          <div className="text-center text-[13px]" style={{ color: 'var(--muted)' }}>
            {cooldown > 0 ? (
              <p>{t('auth.resendOtpIn')?.replace('{seconds}', String(cooldown).padStart(2, '0')) || `Resend in ${cooldown}s`}</p>
            ) : (
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="font-semibold underline text-[#5946D2] disabled:opacity-50"
              >
                {resending ? (t('auth.sendingOtp') || 'Sending...') : (t('auth.resendOtp') || 'Resend OTP')}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => { setStep('email'); setCode(''); setApiError(''); }}
            className="text-[13px] font-semibold text-[#5946D2] hover:text-[#4936BD]"
          >
            {t('auth.editNumber') || 'Edit email'}
          </button>
        </form>
      )}
    </div>
  );
}
