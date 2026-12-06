import { CalendarRange } from 'lucide-react';
import { useTranslation } from '../../i18n/language-context';
import { RANGE_PRESETS, ANALYTICS_PALETTE } from '../../utils/analytics';

/**
 * Date-range selector for the analytics dashboard.
 * Presets mirror the Day 8 spec; "Custom Range" reveals two native date inputs.
 */
export default function RangeFilter({
  preset,
  onPresetChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  onApply,
  disabled,
  rangeLabel,
}) {
  const { t } = useTranslation();
  return (
    <div
      className="rounded-2xl border p-3 sm:p-4"
      style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold mr-1"
          style={{ color: ANALYTICS_PALETTE.deepEmerald }}
        >
          <CalendarRange size={15} /> {t('analytics.period')}
        </span>

        {RANGE_PRESETS.map((option) => {
          const active = preset === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onPresetChange(option.value)}
              className="px-3 py-1.5 rounded-full text-[12px] font-semibold transition-all duration-150 border"
              style={
                active
                  ? {
                      background: ANALYTICS_PALETTE.deepEmerald,
                      color: '#FFFFFF',
                      borderColor: ANALYTICS_PALETTE.deepEmerald,
                      boxShadow: '0 2px 8px rgba(6,78,59,0.25)',
                    }
                  : {
                      background: '#FFFFFF',
                      color: ANALYTICS_PALETTE.darkText,
                      borderColor: ANALYTICS_PALETTE.line,
                    }
              }
            >
              {t(option.labelKey)}
            </button>
          );
        })}
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-end gap-3 mt-3 pt-3 border-t" style={{ borderColor: ANALYTICS_PALETTE.line }}>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-medium" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('analytics.startDate')}
            </span>
            <input
              type="date"
              value={customStart}
              max={customEnd || undefined}
              onChange={(e) => onCustomStartChange(e.target.value)}
              className="px-3 py-1.5 rounded-lg border text-[13px] outline-none"
              style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-medium" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('analytics.endDate')}
            </span>
            <input
              type="date"
              value={customEnd}
              min={customStart || undefined}
              onChange={(e) => onCustomEndChange(e.target.value)}
              className="px-3 py-1.5 rounded-lg border text-[13px] outline-none"
              style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText }}
            />
          </label>
          <button
            type="button"
            onClick={onApply}
            disabled={disabled || !customStart || !customEnd}
            className="px-4 py-1.5 rounded-lg text-[12.5px] font-semibold text-white transition disabled:opacity-50"
            style={{ background: ANALYTICS_PALETTE.champagneGold, color: ANALYTICS_PALETTE.darkEmerald }}
          >
            {t('analytics.apply')}
          </button>
        </div>
      )}

      {rangeLabel && (
        <p className="text-[11.5px] mt-2" style={{ color: ANALYTICS_PALETTE.muted }}>
          {t('analytics.showing')} <span className="font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>{rangeLabel}</span>
        </p>
      )}
    </div>
  );
}
