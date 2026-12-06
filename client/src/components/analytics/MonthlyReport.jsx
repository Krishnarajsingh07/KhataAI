import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, Minus, Trophy } from 'lucide-react';
import { useTranslation } from '../../i18n/language-context';
import { formatINR } from '../../utils/transactions';
import { ANALYTICS_PALETTE, formatPercent } from '../../utils/analytics';

const formatISTDate = (dateVal) => {
  if (!dateVal) return '—';
  return new Date(dateVal).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

function CompareBadge({ metric }) {
  const { t } = useTranslation();
  if (!metric) return null;
  if (!metric.available) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold"
        style={{ background: '#F3F4F6', color: ANALYTICS_PALETTE.muted }}
      >
        <Minus size={11} /> {t('analytics.newVsZero')}
      </span>
    );
  }
  const up = metric.direction === 'up';
  const flat = metric.direction === 'flat';
  const color = flat ? ANALYTICS_PALETTE.muted : up ? '#047857' : '#B91C1C';
  const bg = flat ? '#F3F4F6' : up ? '#ECFDF5' : '#FEF2F2';
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold"
      style={{ background: bg, color }}
    >
      <Icon size={11} /> {formatPercent(Math.abs(metric.changePct))}
    </span>
  );
}

function MetricRow({ label, value, metric, money = true }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t" style={{ borderColor: ANALYTICS_PALETTE.line }}>
      <span className="text-[12.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
        {label}
      </span>
      <div className="flex items-center gap-2.5">
        <span className="text-[14px] font-bold" style={{ color: ANALYTICS_PALETTE.darkText }}>
          {money ? formatINR(value) : value}
        </span>
        <CompareBadge metric={metric} />
      </div>
    </div>
  );
}

export default function MonthlyReport({
  data,
  loading,
  error,
  month,
  onMonthChange,
  availableMonths = [],
}) {
  const { t } = useTranslation();
  return (
    <div className="rounded-2xl border overflow-hidden" style={{ borderColor: ANALYTICS_PALETTE.line, background: '#FFFFFF' }}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b" style={{ borderColor: ANALYTICS_PALETTE.line }}>
        <div className="flex items-center gap-2">
          <CalendarDays size={18} color={ANALYTICS_PALETTE.deepEmerald} />
          <div>
            <h3 className="text-[16px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
              {t('analytics.mrTitle')}
            </h3>
            <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('analytics.mrSubtitle')}
            </p>
          </div>
        </div>

        <label className="flex items-center gap-2 text-[12px]" style={{ color: ANALYTICS_PALETTE.muted }}>
          {t('analytics.monthLabel')}
          <select
            value={month}
            onChange={(e) => onMonthChange(e.target.value)}
            disabled={loading || availableMonths.length === 0}
            className="px-3 py-1.5 rounded-lg border text-[12.5px] font-medium outline-none disabled:opacity-60"
            style={{ borderColor: ANALYTICS_PALETTE.line, color: ANALYTICS_PALETTE.darkText, background: '#FFFFFF' }}
          >
            {availableMonths.length === 0 && <option value={month}>{month}</option>}
            {availableMonths.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
                {m.hasActivity ? '' : ` (${t('analytics.noActivity')})`}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading ? (
        <div className="p-5 space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 rounded-lg bg-stone-100 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <p className="py-10 text-center text-[13px]" style={{ color: ANALYTICS_PALETTE.danger }}>
          {t('analytics.mrError')}
        </p>
      ) : (
        <>
          <div className="flex items-center justify-between px-5 py-3" style={{ background: ANALYTICS_PALETTE.warmWhite }}>
            <div>
              <p className="text-[15px] font-bold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                {data.report?.label || month}
              </p>
              {data.comparison?.previousMonth && (
                <p className="flex items-center gap-1 text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                  {t('analytics.vsMonth', { month: data.comparison.previousMonth.label })}
                  <ArrowRight size={11} />
                </p>
              )}
            </div>
            {data.report?.highestCollectionDay && (
              <div className="text-right">
                <p className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: ANALYTICS_PALETTE.champagneGold }}>
                  <Trophy size={12} /> {t('analytics.highestCollectionDay')}
                </p>
                <p className="text-[12.5px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                  {formatISTDate(data.report.highestCollectionDay.date)} · {formatINR(data.report.highestCollectionDay.amount)}
                </p>
              </div>
            )}
          </div>

          <div>
            <MetricRow label={t('analytics.mrTotalCreditGiven')} value={data.report?.totalCredit} metric={data.comparison?.totalCredit} />
            <MetricRow label={t('analytics.mrTotalPaymentsReceived')} value={data.report?.totalPayments} metric={data.comparison?.totalPayments} />
            <MetricRow label={t('analytics.mrNetOutstanding')} value={data.report?.netOutstanding} metric={data.comparison?.netOutstanding} />
            <MetricRow label={t('analytics.mrNewCustomers')} value={data.report?.newCustomers} metric={data.comparison?.newCustomers} money={false} />
            <MetricRow label={t('analytics.mrTxnCount')} value={data.report?.transactions} metric={data.comparison?.transactions} money={false} />
            <MetricRow
              label={t('analytics.mrCollectionRate')}
              value={data.report ? formatPercent(data.report.collectionRate) : '—'}
              metric={data.comparison?.collectionRate}
              money={false}
            />
          </div>
        </>
      )}
    </div>
  );
}
