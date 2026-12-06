import { MessageSquarePlus, MessageSquare, Trash2 } from 'lucide-react';
import { useTranslation } from '../../i18n/language-context';
import { ASSISTANT_PALETTE, formatRelative } from '../../utils/assistant';

export default function ConversationSidebar({
  conversations = [],
  activeId,
  onNew,
  onSelect,
  onDelete,
  loading,
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col h-full">
      <button
        onClick={onNew}
        className="flex items-center justify-center gap-2 w-full rounded-xl py-2.5 text-[13.5px] font-semibold text-white transition hover:brightness-110 mb-3 flex-shrink-0"
        style={{ background: ASSISTANT_PALETTE.deepEmerald }}
      >
        <MessageSquarePlus size={16} />
        {t('assistant.newConversation')}
      </button>

      <p className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: ASSISTANT_PALETTE.muted }}>
        {t('assistant.previousConversations')}
      </p>

      <div className="flex-1 overflow-y-auto pr-1 space-y-1">
        {loading && (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 rounded-xl animate-pulse" style={{ background: '#F1F5F9' }} />
            ))}
          </div>
        )}

        {!loading && conversations.length === 0 && (
          <p className="text-[12.5px] py-4" style={{ color: ASSISTANT_PALETTE.muted }}>
            {t('assistant.noConversations')}
          </p>
        )}

        {!loading &&
          conversations.map((c) => {
            const active = c._id === activeId;
            return (
              <div
                key={c._id}
                className="group rounded-xl px-3 py-2 cursor-pointer transition flex items-start gap-2"
                style={{
                  background: active ? ASSISTANT_PALETTE.emeraldSoft : 'transparent',
                  border: `1px solid ${active ? '#A7F3D0' : 'transparent'}`,
                }}
                onClick={() => onSelect(c._id)}
                onMouseEnter={(e) => {
                  if (!active) e.currentTarget.style.background = ASSISTANT_PALETTE.warmWhite;
                }}
                onMouseLeave={(e) => {
                  if (!active) e.currentTarget.style.background = 'transparent';
                }}
              >
                <MessageSquare size={15} style={{ color: active ? '#047857' : '#94A3B8', marginTop: 2, flexShrink: 0 }} />
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold truncate" style={{ color: ASSISTANT_PALETTE.darkText }}>
                    {c.title || t('assistant.newConversation')}
                  </p>
                  <p className="text-[11px]" style={{ color: ASSISTANT_PALETTE.muted }}>
                    {formatRelative(c.lastMessageAt, t)} · {t('assistant.messageCount', { count: c.messageCount || 0 })}
                  </p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(c._id);
                  }}
                  className="opacity-0 group-hover:opacity-100 transition p-1 rounded-lg hover:bg-red-50"
                  title={t('assistant.deleteConversation')}
                >
                  <Trash2 size={14} style={{ color: '#EF4444' }} />
                </button>
              </div>
            );
          })}
      </div>
    </div>
  );
}
