import { AlertCircle, Eraser, RefreshCw, Send, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import ChatMessage from '../components/assistant/ChatMessage';
import ConversationSidebar from '../components/assistant/ConversationSidebar';
import InsightPanel from '../components/assistant/InsightPanel';
import SuggestedQuestions from '../components/assistant/SuggestedQuestions';
import Toast from '../components/ui/Toast';
import { useTranslation } from '../i18n/language-context';
import DashboardLayout from '../layouts/DashboardLayout';
import assistantService from '../services/assistantService';
import { ASSISTANT_PALETTE } from '../utils/assistant';

const DEFAULT_SUGGESTIONS = [
  'Rahul ka balance kitna hai?',
  'What is the total outstanding?',
  'Aaj kitna payment mila?',
  'Pichle 7 din ki collection kitni hai?',
  'Sabse jyada udhar kis customer par hai?',
  'Kitne customers ka balance zero hai?',
  'Compare this month with last month.',
  'Show me my business insights.',
];

function TypingBubble() {
  return (
    <div className="flex gap-2.5">
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
        style={{ background: ASSISTANT_PALETTE.deepEmerald }}
      >
        <Sparkles size={15} color={ASSISTANT_PALETTE.champagneGold} />
      </div>
      <div
        className="rounded-2xl px-4 py-3 flex items-center gap-1.5"
        style={{ background: '#FFFFFF', border: `1px solid ${ASSISTANT_PALETTE.line}`, borderLeft: `3px solid ${ASSISTANT_PALETTE.champagneGold}` }}
      >
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-2 h-2 rounded-full"
            style={{ background: '#A7F3D0', animation: `assistantPulse 1s ${i * 0.15}s infinite ease-in-out` }}
          />
        ))}
        <style>{`@keyframes assistantPulse { 0%,80%,100% { opacity:0.35; transform: translateY(0); } 40% { opacity:1; transform: translateY(-3px); } }`}</style>
      </div>
    </div>
  );
}

export default function AssistantPage() {
  const { t } = useTranslation();
  const [conversations, setConversations] = useState([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [threadLoading, setThreadLoading] = useState(false);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const [suggestions, setSuggestions] = useState(DEFAULT_SUGGESTIONS);
  const [provider, setProvider] = useState(null);

  const [insights, setInsights] = useState({ hasData: false, insights: [] });
  const [insightsLoading, setInsightsLoading] = useState(true);

  const [toast, setToast] = useState(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await assistantService.getConversations();
      setConversations(res.data.conversations || []);
    } catch {
      setConversations([]);
    } finally {
      setConversationsLoading(false);
    }
  }, []);

  const loadInsights = useCallback(async () => {
    setInsightsLoading(true);
    try {
      const res = await assistantService.getInsights();
      setInsights({ hasData: !!res.data.hasData, insights: res.data.insights || [] });
    } catch {
      setInsights({ hasData: false, insights: [] });
    } finally {
      setInsightsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [metaRes, convoRes, insightRes] = await Promise.all([
          assistantService.getMeta(),
          assistantService.getConversations(),
          assistantService.getInsights(),
        ]);
        if (cancelled) return;
        setSuggestions(metaRes.data.suggestions?.length ? metaRes.data.suggestions : DEFAULT_SUGGESTIONS);
        setProvider(metaRes.data.provider || null);
        setConversations(convoRes.data.conversations || []);
        setInsights({
          hasData: !!insightRes.data.hasData,
          insights: insightRes.data.insights || [],
        });
      } catch {
        if (cancelled) return;
        setSuggestions(DEFAULT_SUGGESTIONS);
        setConversations([]);
        setInsights({ hasData: false, insights: [] });
      } finally {
        if (!cancelled) {
          setConversationsLoading(false);
          setInsightsLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  const send = useCallback(
    async (text) => {
      const message = String(text ?? '').trim();
      if (!message || sending) return;

      setInput('');
      const optimistic = {
        _id: `tmp-${Date.now()}`,
        role: 'user',
        content: message,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimistic]);
      setSending(true);

      try {
        const res = await assistantService.sendMessage({
          message,
          conversationId: activeId || undefined,
        });
        const { conversation, userMessage, assistantMessage } = res.data;
        if (conversation?._id) setActiveId(conversation._id);
        setMessages((prev) => [
          ...prev.filter((m) => m._id !== optimistic._id),
          userMessage,
          assistantMessage,
        ]);
        loadConversations();
        loadInsights();
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m._id !== optimistic._id));
        setToast({
          type: 'error',
          message: err.response?.data?.message || t('assistant.errorConnect'),
        });
      } finally {
        setSending(false);
        inputRef.current?.focus();
      }
    },
    [activeId, sending, loadConversations, loadInsights, t]
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    send(input);
  };

  const handleNew = () => {
    setActiveId(null);
    setMessages([]);
    inputRef.current?.focus();
  };

  const handleSelect = async (id) => {
    if (id === activeId) return;
    setActiveId(id);
    setThreadLoading(true);
    try {
      const res = await assistantService.getConversation(id);
      setMessages(res.data.messages || []);
    } catch {
      setToast({ type: 'error', message: t('assistant.errorLoadConversation') });
    } finally {
      setThreadLoading(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await assistantService.deleteConversation(id);
      if (id === activeId) {
        setActiveId(null);
        setMessages([]);
      }
      loadConversations();
      setToast({ type: 'success', message: t('assistant.deletedConversation') });
    } catch {
      setToast({ type: 'error', message: t('assistant.errorDeleteConversation') });
    }
  };

  const handleClearThread = async () => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    try {
      await assistantService.clearConversation(activeId);
      setMessages([]);
      loadConversations();
      setToast({ type: 'success', message: t('assistant.clearedConversation') });
    } catch {
      setToast({ type: 'error', message: t('assistant.errorClearConversation') });
    }
  };

  const showEmpty = !threadLoading && messages.length === 0;
  const engineLabel = provider?.externalModelConnected
    ? provider.label || t('assistant.engineExternal')
    : t('assistant.engineRulesOnly');

  return (
    <DashboardLayout breadcrumb={t('nav.aiAssistant')}>
      <div className="flex gap-5">
        {/* Conversations column (desktop) */}
        <aside
          className="hidden lg:flex flex-col w-[268px] flex-shrink-0 rounded-2xl border p-3"
          style={{ background: '#FFFFFF', borderColor: ASSISTANT_PALETTE.line, maxHeight: 'calc(100vh - 96px)', position: 'sticky', top: 0 }}
        >
          <ConversationSidebar
            conversations={conversations}
            activeId={activeId}
            onNew={handleNew}
            onSelect={handleSelect}
            onDelete={handleDelete}
            loading={conversationsLoading}
          />
        </aside>

        {/* Chat column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Header */}
          <div className="rounded-2xl border p-4 mb-4" style={{ background: '#FFFFFF', borderColor: ASSISTANT_PALETTE.line }}>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ background: ASSISTANT_PALETTE.deepEmerald }}
                >
                  <Sparkles size={19} color={ASSISTANT_PALETTE.champagneGold} />
                </div>
                <div>
                  <h1 className="text-[17px] font-bold" style={{ color: ASSISTANT_PALETTE.darkText }}>
                    {t('assistant.title')}
                  </h1>
                  <p className="text-[12px]" style={{ color: ASSISTANT_PALETTE.muted }}>
                    {t('assistant.subtitle')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleNew}
                  className="text-[12.5px] font-semibold rounded-lg px-3 py-2 transition lg:hidden"
                  style={{ background: ASSISTANT_PALETTE.warmWhite, border: `1px solid ${ASSISTANT_PALETTE.line}`, color: ASSISTANT_PALETTE.darkText }}
                >
                  {t('assistant.newShort')}
                </button>
                <button
                  onClick={handleClearThread}
                  disabled={messages.length === 0}
                  className="flex items-center gap-1.5 text-[12.5px] font-semibold rounded-lg px-3 py-2 transition disabled:opacity-40"
                  style={{ background: ASSISTANT_PALETTE.warmWhite, border: `1px solid ${ASSISTANT_PALETTE.line}`, color: ASSISTANT_PALETTE.darkText }}
                >
                  <Eraser size={14} />
                  {t('assistant.clear')}
                </button>
              </div>
            </div>

            {/* Engine / honesty badge */}
            <div className="flex items-center gap-2 mt-3">
              <span className="text-[10.5px] font-bold uppercase tracking-wider px-2 py-1 rounded-md" style={{ background: ASSISTANT_PALETTE.goldSoft, color: '#92400E' }}>
                {t('assistant.engineBadge')}
              </span>
              <span className="text-[11.5px]" style={{ color: ASSISTANT_PALETTE.muted }}>
                {engineLabel}
              </span>
            </div>
          </div>

          {/* Empty state: welcome + insights + suggestions */}
          {showEmpty && (
            <div className="space-y-4 mb-4">
              <div
                className="rounded-2xl p-5"
                style={{ background: `linear-gradient(135deg, ${ASSISTANT_PALETTE.deepEmerald}, ${ASSISTANT_PALETTE.darkEmerald})` }}
              >
                <p className="text-[15px] font-bold text-white">{t('assistant.welcomeTitle')}</p>
                <p className="text-[13px] mt-1" style={{ color: 'rgba(255,255,255,0.8)' }}>
                  {t('assistant.welcomeBody')}
                </p>
              </div>

              <InsightPanel
                insights={insights.insights}
                hasData={insights.hasData}
                loading={insightsLoading}
                onAskMore={() => send('Show me my business insights.')}
              />

              <SuggestedQuestions
                questions={suggestions}
                onPick={(q) => send(q)}
                disabled={sending}
              />
            </div>
          )}

          {/* Thread */}
          {threadLoading && (
            <div className="flex justify-center py-8">
              <RefreshCw size={18} className="animate-spin" style={{ color: ASSISTANT_PALETTE.muted }} />
            </div>
          )}

          {!threadLoading && (
            <div className="space-y-5 flex-1">
              {messages.map((m) => (
                <ChatMessage key={m._id} message={m} />
              ))}
              {sending && <TypingBubble />}
            </div>
          )}

          {/* No-data hint when thread has only an error state */}
          {!threadLoading && messages.length > 0 && !sending && (
            <p className="text-[11px] mt-3 flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
              <AlertCircle size={12} />
              {t('assistant.footerHint')}
            </p>
          )}

          <div ref={bottomRef} />

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="mt-4 flex items-center gap-2 rounded-2xl border p-2 pl-4"
            style={{ background: '#FFFFFF', borderColor: ASSISTANT_PALETTE.line, position: 'sticky', bottom: 0 }}
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('assistant.inputPlaceholder')}
              maxLength={500}
              className="flex-1 text-[14px] outline-none bg-transparent py-2"
              style={{ color: ASSISTANT_PALETTE.darkText }}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="flex items-center justify-center w-10 h-10 rounded-xl text-white transition disabled:opacity-40"
              style={{ background: ASSISTANT_PALETTE.deepEmerald }}
              title={t('assistant.send')}
            >
              {sending ? <RefreshCw size={17} className="animate-spin" /> : <Send size={17} />}
            </button>
          </form>
        </div>
      </div>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
