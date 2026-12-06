import { Sparkles, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../i18n/language-context';
import { formatINR } from '../../utils/transactions';
import {
  ASSISTANT_PALETTE,
  CARD_TONES,
  formatISTTime,
  INTENT_LABELS,
} from '../../utils/assistant';

function SummaryCard({ label, value, tone = 'neutral' }) {
  const t = CARD_TONES[tone] || CARD_TONES.neutral;
  return (
    <div
      className="rounded-xl px-3 py-2 min-w-[104px]"
      style={{ background: t.bg, border: `1px solid ${t.border}` }}
    >
      <p className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: '#64748B' }}>
        {label}
      </p>
      <p className="text-[15px] font-bold mt-0.5" style={{ color: t.value }}>
        {value}
      </p>
    </div>
  );
}

function CustomerChip({ customer, onOpen }) {
  const { t } = useTranslation();
  return (
    <button
      onClick={() => onOpen(customer._id)}
      className="inline-flex items-center gap-1.5 rounded-full pl-2 pr-3 py-1 text-[12.5px] font-semibold transition hover:brightness-95"
      style={{ background: ASSISTANT_PALETTE.emeraldSoft, border: '1px solid #A7F3D0', color: '#047857' }}
      title={t('assistant.openLedger')}
    >
      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white" style={{ background: '#047857' }}>
        {customer.name?.charAt(0)?.toUpperCase()}
      </span>
      {customer.name}
      {typeof customer.outstandingBalance === 'number' && (
        <span style={{ color: '#0F766E' }}>· {formatINR(customer.outstandingBalance)}</span>
      )}
    </button>
  );
}

export default function ChatMessage({ message }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const isUser = message.role === 'user';
  const cards = message.data?.cards || [];
  const customers = message.data?.customers || [];
  const meta = message.data?.meta || {};
  const openCustomer = (id) => navigate(`/customers/${id}`);

  const intentKey = meta.intent ? INTENT_LABELS[meta.intent] : '';
  const intentLabel = intentKey ? t(intentKey) : '';
  const badgeLabel = intentLabel && intentLabel !== intentKey ? intentLabel : t('assistant.engineBadge');
  const engineTitle =
    meta.engine === 'rules-engine' ? t('assistant.engineTooltip') : meta.engine;

  return (
    <div className={`flex gap-2.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
      {/* Avatar */}
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
        style={{
          background: isUser ? '#ECFDF5' : ASSISTANT_PALETTE.deepEmerald,
          border: isUser ? '1px solid #A7F3D0' : 'none',
        }}
      >
        {isUser ? (
          <User size={16} style={{ color: '#047857' }} />
        ) : (
          <Sparkles size={15} color={ASSISTANT_PALETTE.champagneGold} />
        )}
      </div>

      {/* Bubble */}
      <div className={`max-w-[86%] sm:max-w-[74%] ${isUser ? 'items-end' : 'items-start'} flex flex-col`}>
        <div
          className="rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed whitespace-pre-line"
          style={
            isUser
              ? { background: ASSISTANT_PALETTE.deepEmerald, color: '#FFFFFF', borderTopRightRadius: 4 }
              : {
                  background: '#FFFFFF',
                  color: ASSISTANT_PALETTE.darkText,
                  border: `1px solid ${ASSISTANT_PALETTE.line}`,
                  borderLeft: `3px solid ${ASSISTANT_PALETTE.champagneGold}`,
                  borderTopLeftRadius: 4,
                }
          }
        >
          {message.content}
        </div>

        {/* Financial summary cards */}
        {!isUser && cards.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {cards.map((c, i) => (
              <SummaryCard key={`${c.label}-${i}`} label={c.label} value={c.value} tone={c.tone} />
            ))}
          </div>
        )}

        {/* Clickable customer names → existing ledger */}
        {!isUser && customers.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {customers.map((c) => (
              <CustomerChip key={c._id} customer={c} onOpen={openCustomer} />
            ))}
          </div>
        )}

        {/* Meta row */}
        <div className={`flex items-center gap-2 mt-1 px-1 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
          <span className="text-[10.5px]" style={{ color: '#A8A29E' }}>
            {formatISTTime(message.createdAt)} IST
          </span>
          {!isUser && (
            <span
              className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded"
              style={{ background: ASSISTANT_PALETTE.goldSoft, color: '#92400E' }}
              title={engineTitle}
            >
              {badgeLabel}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
