import { Loader2, MessageCircle, Phone, Send } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from '../i18n/language-context';
import authService from '../services/authService';
import { normalizeIndianPhone, validatePhone } from '../utils/validators';

const INK = '#1E1B4B';

function getOtpErrorMessage(err, t, fallbackKey) {
  const status = err?.response?.status;
  const code = err?.response?.data?.code;
  if (!err?.response) return t('auth.serverUnavailable') || 'Something went wrong, please retry';
  if (code === 'OTP_NOT_CONFIGURED' || status === 501 || status === 503) {
    return t('auth.otpServiceUnavailable') || 'This login method is temporarily unavailable. Please use password login.';
  }
  if (code === 'INVALID_PHONE') return err.response?.data?.message || t('validation.phoneInvalid');
  if (code === 'SESSION_EXPIRED') return t('auth.sessionExpired') || 'Code expired, please retry';
  if (code === 'WAITING_FOR_MESSAGE') return t('auth.waitingForMessage') || 'Waiting for verification...';
  return err.response?.data?.message || t(fallbackKey);
}

export default function WhatsAppLoginForm({ onSuccess }) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState('phone'); // 'phone' | 'waiting'
  const [waLink, setWaLink] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [polling, setPolling] = useState(false);

  const handlePhoneChange = (e) => {
    let digits = e.target.value.replace(/\D/g, '');
    if (digits.length > 10 && digits.startsWith('91')) {
      digits = digits.slice(2);
    }
    digits = digits.slice(0, 10);
    setPhone(digits);
    if (fieldError) setFieldError('');
    if (apiError) setApiError('');
  };

  const handleRequest = async (e) => {
    e.preventDefault();
    const normalized = normalizeIndianPhone(phone);
    if (!normalized || !validatePhone(normalized)) {
      setFieldError(t('validation.phoneInvalid') || 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setLoading(true);
    setFieldError('');
    setApiError('');
    try {
      const res = await authService.requestWhatsAppOtp(normalized);
      const data = res?.data;
      if (data?.success === false) {
        setApiError(getOtpErrorMessage({ response: { status: res?.status, data } }, t, 'auth.otpRequestFailed'));
        return;
      }
      setWaLink(data?.wa_link || '');
      setSessionId(data?.session_id || '');
      setPhone(normalized);
      setStep('waiting');
      startPolling(normalized, data?.session_id);
    } catch (err) {
      setApiError(getOtpErrorMessage(err, t, 'auth.otpRequestFailed'));
    } finally {
      setLoading(false);
    }
  };

  const startPolling = (phone, sid) => {
    setPolling(true);
    let attempts = 0;
    const maxAttempts = 40; // 2 minutes (40 * 3s)
    const interval = setInterval(async () => {
      attempts++;
      if (attempts >= maxAttempts) {
        clearInterval(interval);
        setPolling(false);
        setApiError(t('auth.sessionExpired') || 'Code expired, please retry');
        setStep('phone');
        setWaLink('');
        setSessionId('');
        return;
      }
      try {
        const res = await authService.verifyWhatsAppOtp(phone, sid);
        const data = res?.data;
        if (data?.success && data?.token) {
          clearInterval(interval);
          setPolling(false);
          localStorage.setItem('token', data.token);
          onSuccess?.(data.user);
          return;
        }
        if (data?.code === 'WAITING_FOR_MESSAGE') {
          // keep polling
          return;
        }
        if (data?.code === 'SESSION_EXPIRED' || res?.status === 410) {
          clearInterval(interval);
          setPolling(false);
          setApiError(t('auth.sessionExpired') || 'Code expired, please retry');
          setStep('phone');
          setWaLink('');
          setSessionId('');
        }
      } catch (err) {
        const code = err?.response?.data?.code;
        if (code === 'WAITING_FOR_MESSAGE') return;
        if (code === 'SESSION_EXPIRED' || err?.response?.status === 410) {
          clearInterval(interval);
          setPolling(false);
          setApiError(t('auth.sessionExpired') || 'Code expired, please retry');
          setStep('phone');
          setWaLink('');
          setSessionId('');
        }
        // network errors: keep polling
      }
    }, 3000);
  };

  return (
    <div className="space-y-4">
      {apiError && (
        <div role="alert" className="px-4 py-3 rounded-xl border border-red-200 bg-[#FEF2F2] text-[13px] text-[#B91C1C] font-medium">
          {apiError}
        </div>
      )}

      {step === 'phone' && (
        <form onSubmit={handleRequest} noValidate className="space-y-4">
          <div>
            <label htmlFor="wa-phone" className="block text-[13px] font-medium mb-2" style={{ color: INK }}>
              {t('auth.mobileNumber') || 'Mobile Number'}
            </label>
            <div className="flex items-center rounded-xl bg-[#FFFFFF] border-2 border-[#C7D2FE] focus-within:border-[#4F46E5] shadow-sm transition-all">
              <span className="flex items-center gap-1.5 px-3 py-3 text-[15px] font-semibold border-r border-[#C7D2FE] select-none bg-[#EEF2FF] rounded-l-[10px] text-[#1E1B4B]">
                +91
              </span>
              <input
                id="wa-phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                autoFocus
                maxLength={10}
                value={phone}
                onChange={handlePhoneChange}
                placeholder={t('auth.mobileInputPlaceholder') || '10-digit mobile number'}
                aria-invalid={Boolean(fieldError)}
                className="flex-1 min-w-0 px-3 py-3 bg-transparent outline-none text-[15px] tracking-wider placeholder:text-[#55557A]"
                style={{ color: INK }}
              />
            </div>
            {fieldError && <p className="mt-1.5 text-[12px] font-medium text-[#B91C1C]">{fieldError}</p>}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-[50px] flex items-center justify-center gap-2 rounded-[10px] border border-[#5946D2] bg-[#FFFFFF] text-[14px] font-semibold text-[#5946D2] transition hover:bg-[#F8F9FE] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading && <Loader2 size={18} className="animate-spin" />}
            {loading ? (t('auth.sendingOtp') || 'Sending...') : (t('auth.sendCodeWhatsApp') || 'Send code on WhatsApp')}
          </button>
        </form>
      )}

      {step === 'waiting' && (
        <div className="space-y-4 text-center">
          <p className="text-[14px]" style={{ color: 'var(--muted)' }}>
            {t('auth.waitingForVerification') || 'Waiting for verification...'}
          </p>

          {waLink && (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-[50px] flex items-center justify-center gap-2 rounded-[10px] bg-[#25D366] text-[14px] font-semibold text-white transition hover:bg-[#1ebe5d]"
            >
              <MessageCircle size={18} />
              {t('auth.openWhatsAppSendCode') || 'Open WhatsApp & Send Code'}
            </a>
          )}

          {polling && (
            <div className="flex items-center justify-center gap-2 text-[13px]" style={{ color: 'var(--muted)' }}>
              <Loader2 size={16} className="animate-spin" />
              {t('auth.verifyingOtp') || 'Verifying...'}
            </div>
          )}

          <button
            type="button"
            onClick={() => { setStep('phone'); setWaLink(''); setSessionId(''); setPolling(false); }}
            className="text-[13px] font-semibold text-[#5946D2] hover:text-[#4936BD]"
          >
            {t('auth.retry') || 'Retry'}
          </button>
        </div>
      )}
    </div>
  );
}
