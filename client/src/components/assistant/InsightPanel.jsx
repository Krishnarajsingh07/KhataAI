import { TrendingUp } from 'lucide-react';
import { useTranslation } from '../../i18n/language-context';
import { ASSISTANT_PALETTE, INSIGHT_TONES } from '../../utils/assistant';

export default function InsightPanel({ insights = [], hasData, loading, onAskMore }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-2xl border p-4" style={{ background: '#FFFFFF', borderColor: ASSISTANT_PALETTE.line }}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <TrendingUp size={16} style={{ color: ASSISTANT_PALETTE.deepEmerald }} />
          <p className="text-[13px] font-bold" style={{ color: ASSISTANT_PALETTE.darkText }}>
            {t('assistant.insightsTitle')}
          </p>
        </div>
        {onAskMore && (
          <button
            onClick={onAskMore}
            className="text-[11.5px] font-semibold"
            style={{ color: '#047857' }}
          >
            {t('assistant.askAssistant')}
          </button>
        )}
      </div>

      {loading && (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 rounded-xl animate-pulse" style={{ background: '#F1F5F9' }} />
          ))}
        </div>
      )}

      {!loading && (!hasData || insights.length === 0) && (
        <p className="text-[12.5px]" style={{ color: ASSISTANT_PALETTE.muted }}>
          {t('assistant.insightsEmpty')}
        </p>
      )}

      {!loading && hasData && insights.length > 0 && (
        <div className="space-y-2">
          {insights.map((insight, i) => {
            const tone = INSIGHT_TONES[insight.tone] || INSIGHT_TONES.neutral;
            return (
              <div
                key={`${insight.type}-${i}`}
                className="rounded-xl px-3 py-2"
                style={{ background: tone.bg, border: `1px solid ${tone.border}` }}
              >
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: tone.dot }} />
                  <p className="text-[12px] font-bold" style={{ color: ASSISTANT_PALETTE.darkText }}>
                    {insight.title}
                  </p>
                </div>
                <p className="text-[12px] mt-0.5 pl-3.5" style={{ color: '#475569' }}>
                  {insight.detail}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
