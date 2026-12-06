import { Lightbulb } from 'lucide-react';
import { useTranslation } from '../../i18n/language-context';
import { ASSISTANT_PALETTE } from '../../utils/assistant';

export default function SuggestedQuestions({ questions = [], onPick, disabled }) {
  const { t } = useTranslation();
  if (!questions.length) return null;
  return (
    <div className="rounded-2xl border p-4" style={{ background: '#FFFFFF', borderColor: ASSISTANT_PALETTE.line }}>
      <div className="flex items-center gap-2 mb-3">
        <Lightbulb size={16} style={{ color: '#B45309' }} />
        <p className="text-[13px] font-bold" style={{ color: ASSISTANT_PALETTE.darkText }}>
          {t('assistant.tryAsking')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {questions.map((q) => (
          <button
            key={q}
            disabled={disabled}
            onClick={() => onPick(q)}
            className="text-left text-[12.5px] font-medium rounded-full px-3.5 py-1.5 transition hover:brightness-95 disabled:opacity-50"
            style={{
              background: ASSISTANT_PALETTE.warmWhite,
              border: `1px solid ${ASSISTANT_PALETTE.line}`,
              color: ASSISTANT_PALETTE.darkText,
            }}
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
