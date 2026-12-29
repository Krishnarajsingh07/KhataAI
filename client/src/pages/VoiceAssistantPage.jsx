import {
  Mic,
  Volume2,
  VolumeX,
  StopCircle,
  RefreshCw,
  Trash2,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
  Send,
} from 'lucide-react';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { useTranslation } from '../i18n/language-context';
import { LANGUAGES as SUPPORTED_LANGUAGES, speechLocaleFor } from '../i18n/speechLocales';
import DashboardLayout from '../layouts/DashboardLayout';
import voiceService from '../services/voiceService';
import Toast from '../components/ui/Toast';

export default function VoiceAssistantPage() {
  const { t, lang, languages } = useTranslation();

  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  const recognitionRef = useRef(null);

  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const [recognitionError, setRecognitionError] = useState(null);

  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');

  const [history, setHistory] = useState([]);
  const [manualInput, setManualInput] = useState('');

  const [voiceLang, setVoiceLang] = useState(lang);
  const [toast, setToast] = useState(null);
  const [confirmation, setConfirmation] = useState(null);

  // Text-to-speech
  const stopSpeaking = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text) => {
      if (isMuted || !text || !('speechSynthesis' in window)) {
        return;
      }

      stopSpeaking();

      const utterance = new SpeechSynthesisUtterance(text);

      utterance.lang = speechLocaleFor(voiceLang);

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    },
    [isMuted, voiceLang, stopSpeaking]
  );

  // Stop listening
  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }

    setIsListening(false);
  }, []);

  // Browsers without the Speech API can never start listening. Derive that
  // message at render time instead of pushing state from an effect.
  const recognitionErrorDisplay = SpeechRecognition ? recognitionError : 'not-supported';

  // Speech recognition setup
  useEffect(() => {
    if (!SpeechRecognition) return undefined;

    const recognition = new SpeechRecognition();

    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = speechLocaleFor(voiceLang);

    recognition.onstart = () => {
      setIsListening(true);
      setRecognitionError(null);
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
    };

    recognition.onresult = (event) => {
      let finalText = '';
      let interimText = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];

        if (result.isFinal) {
          finalText += result[0].transcript;
        } else {
          interimText += result[0].transcript;
        }
      }

      if (finalText) {
        setTranscript((previous) =>
          previous
            ? `${previous} ${finalText}`
            : finalText
        );
      }

      setInterimTranscript(interimText);
    };

    recognition.onerror = (event) => {
      setRecognitionError(event.error);
      setIsListening(false);

      console.warn('Speech recognition error:', event.error);
    };

    recognitionRef.current = recognition;

    return () => {
      recognition.abort();
      window.speechSynthesis?.cancel();
    };
  }, [voiceLang, SpeechRecognition]);

  // Start microphone
  const startListening = useCallback(() => {
    if (!recognitionRef.current) {
      setToast({
        type: 'error',
        message: 'Speech recognition is not supported in this browser.',
      });
      return;
    }

    try {
      setTranscript('');
      setInterimTranscript('');
      setRecognitionError(null);

      recognitionRef.current.start();
    } catch (error) {
      console.error(error);

      setToast({
        type: 'error',
        message: 'Unable to start microphone. Please try again.',
      });
    }
  }, []);

  // Process command using existing voice service
  const processCommand = useCallback(
    async (command) => {
      const message = command.trim();

      if (!message || isProcessing) return;

      stopListening();
      setIsProcessing(true);
      setTranscript('');
      setInterimTranscript('');

      const userMessage = {
        role: 'user',
        content: message,
        timestamp: new Date(),
      };

      setHistory((previous) => [...previous, userMessage]);

      try {
        // Real endpoint: POST /api/voice/process → { kind, answer|message, pendingAction }
        const { data } = await voiceService.processVoice({ transcription: message });

        const reply =
          data?.answer ||
          data?.message ||
          'Command processed successfully.';

        const assistantMessage = {
          role: 'assistant',
          content: reply,
          timestamp: new Date(),
        };

        setHistory((previous) => [
          ...previous,
          assistantMessage,
        ]);

        // A transaction command stays a *pending* action until the user confirms.
        const pendingActionId = data?.pendingAction?._id || data?.pendingActionId;
        if (
          pendingActionId &&
          (data?.kind === 'transaction' ||
            (data?.kind === 'duplicate' && data?.status === 'pending'))
        ) {
          setConfirmation({ actionId: pendingActionId, message: data?.message || reply });
        }

        speak(reply);
      } catch (error) {
        console.error('Voice assistant error:', error);

        const errorMessage =
          error?.response?.data?.message ||
          'Unable to process your request. Please try again.';

        setHistory((previous) => [
          ...previous,
          {
            role: 'assistant',
            content: errorMessage,
            timestamp: new Date(),
          },
        ]);

        setToast({
          type: 'error',
          message: errorMessage,
        });
      } finally {
        setIsProcessing(false);
      }
    },
    [
      isProcessing,
      stopListening,
      speak,
    ]
  );

  // Submit manual input
  const handleManualSubmit = (event) => {
    event.preventDefault();

    if (!manualInput.trim()) return;

    processCommand(manualInput);
    setManualInput('');
  };

  // Mute/unmute
  const toggleMute = useCallback(() => {
    setIsMuted((previous) => {
      if (!previous) {
        stopSpeaking();
      }

      return !previous;
    });
  }, [stopSpeaking]);

  // Clear conversation
  const clearHistory = () => {
    setHistory([]);
    setTranscript('');
    setInterimTranscript('');
    setConfirmation(null);
  };

  // Confirmation handlers
  const handleConfirmation = async (approved) => {
    if (!confirmation) return;

    try {
      if (approved) {
        await voiceService.confirmVoice(confirmation.actionId);
      } else {
        await voiceService.cancelVoice(confirmation.actionId);
      }

      setToast({
        type: 'success',
        message: approved ? 'Action confirmed.' : 'Action cancelled.',
      });
    } catch (error) {
      console.error(error);

      setToast({
        type: 'error',
        message:
          error?.response?.data?.message ||
          'Unable to process confirmation.',
      });
    } finally {
      setConfirmation(null);
    }
  };

  return (
    <DashboardLayout breadcrumb={t('voice.title')}>
      <div className="space-y-5 pb-8">

        {/* Page header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-bold" style={{ color: 'var(--text)', letterSpacing: '-0.02em' }}>
              {t('voice.title')}
            </h1>
            <p className="text-[13.5px] mt-0.5" style={{ color: 'var(--muted)' }}>
              {t('voice.subtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={clearHistory}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border text-[13.5px] font-semibold transition self-start sm:self-auto"
            style={{ borderColor: 'var(--border)', color: 'var(--muted)', background: 'var(--surface)' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'white'; }}
          >
            <Trash2 size={16} />
            {t('voice.clearConversation')}
          </button>
        </div>

        {/* Language selector */}
        <div
          className="bg-white rounded-2xl p-5"
          style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}
        >
          <label className="block text-[12.5px] font-semibold mb-2" style={{ color: 'var(--muted)' }}>
            {t('voice.language')}
          </label>
          <select
            value={voiceLang}
            onChange={(e) => { stopListening(); setVoiceLang(e.target.value); }}
            disabled={isListening || isProcessing}
            aria-label={t('voice.language')}
            className="voice-lang-select w-full sm:w-72 px-4 py-3 text-[14px] rounded-xl border outline-none transition-all"
          >
            {(languages?.length ? languages : SUPPORTED_LANGUAGES).map((l) => (
              <option key={l.code} value={l.code}>{l.label || l.name}</option>
            ))}
          </select>
        </div>

        {/* Main voice panel — dark card */}
        <div
          className="rounded-2xl p-7 text-center relative overflow-hidden"
          style={{ background: '#1A2535', border: '1px solid rgba(255,255,255,0.08)' }}
        >
          {/* Subtle radial background */}
          <div className="absolute inset-0 opacity-20"
            style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(4,120,87,0.4) 0%, transparent 65%)' }} />

          {/* Status orb */}
          <div className="relative z-10 flex justify-center mb-6">
            <div
              className="w-28 h-28 rounded-full flex items-center justify-center transition-all duration-300"
              style={{
                background: isListening
                  ? 'rgba(239,68,68,0.15)'
                  : isProcessing
                  ? 'rgba(234,179,8,0.12)'
                  : isSpeaking
                  ? 'rgba(4,120,87,0.15)'
                  : 'rgba(255,255,255,0.08)',
                border: isListening
                  ? '2px solid rgba(239,68,68,0.5)'
                  : isProcessing
                  ? '2px solid rgba(234,179,8,0.4)'
                  : isSpeaking
                  ? '2px solid rgba(4,120,87,0.5)'
                  : '2px solid rgba(255,255,255,0.12)',
                boxShadow: isListening ? '0 0 40px rgba(239,68,68,0.2)' : isSpeaking ? '0 0 40px rgba(4,120,87,0.2)' : 'none',
              }}
            >
              {isProcessing ? (
                <Loader2 size={48} className="animate-spin" style={{ color: '#EAB308' }} />
              ) : isListening ? (
                <Mic size={48} style={{ color: '#EF4444' }} />
              ) : isSpeaking ? (
                <Volume2 size={48} style={{ color: '#4ADE80' }} />
              ) : (
                <Mic size={48} style={{ color: 'rgba(255,255,255,0.7)' }} />
              )}
            </div>
          </div>

          {/* Status text */}
          <h2 className="relative z-10 text-[20px] font-bold text-white mb-1.5">
            {isListening
              ? t('voice.listening')
              : isProcessing
              ? t('voice.processing')
              : isSpeaking
              ? t('voice.speaking')
              : t('voice.idle')}
          </h2>
          <p className="relative z-10 text-[13.5px]" style={{ color: 'rgba(255,255,255,0.5)' }}>
            Speak naturally in {voiceLang === 'en' ? 'English' : voiceLang === 'hi' ? 'Hindi' : voiceLang === 'mr' ? 'Marathi' : voiceLang === 'gu' ? 'Gujarati' : 'Hinglish'}
          </p>

          {/* Action buttons */}
          <div className="relative z-10 flex flex-wrap justify-center gap-3 mt-7">
            {!isListening ? (
              <button
                type="button"
                onClick={startListening}
                disabled={isProcessing}
                className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-[14px] text-white transition disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
                onMouseEnter={(e) => { if (!isProcessing) e.currentTarget.style.opacity = '0.9'; }}
                onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
              >
                <Mic size={18} />
                {t('voice.startListening')}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopListening}
                className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-[14px] text-white transition"
                style={{ background: '#DC2626' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#B91C1C'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#DC2626'; }}
              >
                <StopCircle size={18} />
                {t('voice.stopListening')}
              </button>
            )}

            <button
              type="button"
              onClick={toggleMute}
              className="flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-[14px] transition"
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.12)',
                color: 'rgba(255,255,255,0.8)',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.14)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; }}
            >
              {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              {isMuted ? t('voice.unmute') : t('voice.mute')}
            </button>

            {isSpeaking && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-[14px] transition"
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  color: 'rgba(255,255,255,0.8)',
                }}
              >
                <StopCircle size={18} />
                {t('voice.stopSpeaking')}
              </button>
            )}
          </div>

          {/* Recognition error */}
          {recognitionErrorDisplay && (
            <div className="relative z-10 mt-5 flex items-center justify-center gap-2 text-[13px]"
              style={{ color: '#FCA5A5' }}>
              <AlertCircle size={16} />
              {recognitionErrorDisplay === 'not-supported'
                ? t('voice.micNotSupported')
                : recognitionErrorDisplay === 'not-allowed'
                ? t('voice.micPermissionDenied')
                : `${t('voice.errorListening')}: ${recognitionErrorDisplay}`}
            </div>
          )}

          {/* Live transcript */}
          {(transcript || interimTranscript) && (
            <div
              className="relative z-10 mt-6 p-4 rounded-xl text-left"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}
            >
              <p className="text-[11.5px] font-semibold uppercase tracking-widest mb-2"
                style={{ color: 'rgba(255,255,255,0.4)' }}>
                {t('voice.yourTranscription')}
              </p>
              <p className="text-[14px] text-white">
                {transcript}{' '}
                <span style={{ color: 'rgba(255,255,255,0.4)' }}>{interimTranscript}</span>
              </p>
              {transcript.trim() && (
                <button
                  type="button"
                  onClick={() => processCommand(transcript)}
                  disabled={isProcessing}
                  className="mt-3 px-4 py-2 text-[13px] font-semibold rounded-lg text-white transition disabled:opacity-50"
                  style={{ background: 'rgba(4,120,87,0.4)', border: '1px solid rgba(4,120,87,0.5)' }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(4,120,87,0.6)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(4,120,87,0.4)'; }}
                >
                  {t('voice.processing') === 'Processing…' ? 'Send Command' : t('voice.processing')}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Manual input */}
        <form
          onSubmit={handleManualSubmit}
          className="flex gap-2"
        >
          <input
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder={t('voice.placeholder') || 'Speak or type your message...'}
            className="flex-1 min-w-0 px-4 py-3.5 text-[14px] rounded-xl border outline-none transition-all bg-white"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            onFocus={(e) => { e.target.style.borderColor = '#047857'; e.target.style.boxShadow = '0 0 0 3px rgba(4,120,87,0.08)'; }}
            onBlur={(e) => { e.target.style.borderColor = '#E7E5E4'; e.target.style.boxShadow = 'none'; }}
          />
          <button
            type="submit"
            disabled={isProcessing || !manualInput.trim()}
            className="px-5 rounded-xl text-white font-semibold transition disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}
          >
            <Send size={20} />
          </button>
        </form>

        {/* Conversation history */}
        <div
          className="bg-white rounded-2xl overflow-hidden"
          style={{ border: '1px solid #E7E5E4', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}
        >
          <div
            className="flex items-center justify-between px-5 py-4 border-b"
            style={{ borderColor: 'var(--border)' }}
          >
            <h2 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>
              {t('voice.conversationHistory')}
            </h2>
            <button
              type="button"
              onClick={clearHistory}
              className="p-2 rounded-lg transition"
              style={{ color: 'var(--muted)' }}
              title={t('voice.clearConversation')}
              onMouseEnter={(e) => { e.currentTarget.style.color = '#DC2626'; e.currentTarget.style.background = '#FEF2F2'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = '#A8A29E'; e.currentTarget.style.background = 'transparent'; }}
            >
              <RefreshCw size={16} />
            </button>
          </div>

          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-3"
                style={{ background: 'var(--surface)' }}>
                <Mic size={22} style={{ color: 'var(--muted)' }} strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold mb-1" style={{ color: 'var(--muted)' }}>
                {t('voice.noConversation')}
              </p>
            </div>
          ) : (
            <div className="p-4 space-y-3 max-h-96 overflow-y-auto">
              {history.map((item, index) => (
                <div
                  key={`${index}-${item.timestamp}`}
                  className={`p-4 rounded-xl max-w-[88%] ${item.role === 'user' ? 'ml-auto' : 'mr-auto'}`}
                  style={
                    item.role === 'user'
                      ? { background: 'linear-gradient(135deg, #065F46, #047857)', color: 'white' }
                      : { background: 'var(--surface)', color: 'var(--text)', border: '1px solid #E7E5E4' }
                  }
                >
                  <p className="text-[11px] font-semibold uppercase tracking-widest mb-1.5 opacity-70">
                    {item.role === 'user' ? t('voice.yourTranscription')?.replace(':', '').trim() || 'You' : 'KhataAI'}
                  </p>
                  <p className="text-[13.5px] leading-relaxed">{item.content}</p>
                  <p className="text-[11px] mt-2 opacity-50">
                    {new Date(item.timestamp).toLocaleTimeString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Confirmation card */}
        {confirmation && (
          <div
            className="rounded-2xl p-5"
            style={{ background: '#FFFBEB', border: '1px solid #FDE68A' }}
          >
            <div className="flex items-center gap-2 mb-3">
              <AlertCircle size={18} style={{ color: '#D97706' }} />
              <h3 className="text-[15px] font-bold" style={{ color: '#92400E' }}>
                {t('voice.confirmTransaction')}
              </h3>
            </div>
            <p className="text-[13.5px] mb-5" style={{ color: '#78350F' }}>
              {confirmation.message || t('voice.confirmTitle')}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => handleConfirmation(true)}
                className="flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[13.5px] rounded-xl transition"
                style={{ background: '#047857' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#065F46'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#047857'; }}
              >
                <CheckCircle size={16} />
                {t('voice.confirmButton')}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmation(false)}
                className="flex items-center gap-2 px-5 py-2.5 text-white font-semibold text-[13.5px] rounded-xl transition"
                style={{ background: '#DC2626' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#B91C1C'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#DC2626'; }}
              >
                <XCircle size={16} />
                {t('voice.cancelButton')}
              </button>
            </div>
          </div>
        )}

        {toast && <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />}
      </div>
    </DashboardLayout>
  );
}