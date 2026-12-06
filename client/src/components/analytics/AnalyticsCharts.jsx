import { AlertTriangle, BarChart3, Inbox } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatINR } from '../../utils/transactions';
import { useTranslation } from '../../i18n/language-context';
import {
  ANALYTICS_PALETTE,
  CHART_COLORS,
  formatCompactINR,
  formatPercent,
  pieColor,
} from '../../utils/analytics';

// ─── Tooltip ─────────────────────────────────────────────────────────────────

function ChartTooltip({ active, payload, label, mode = 'money' }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div
      className="rounded-xl border bg-white px-3 py-2 shadow-lg text-[12px]"
      style={{ borderColor: ANALYTICS_PALETTE.line }}
    >
      <p className="font-semibold mb-1" style={{ color: ANALYTICS_PALETTE.darkText }}>
        {label}
      </p>
      {payload.map((entry) => (
        <p key={entry.dataKey || entry.name} className="flex items-center gap-2" style={{ color: entry.color }}>
          <span className="w-2 h-2 rounded-full" style={{ background: entry.color }} />
          <span style={{ color: ANALYTICS_PALETTE.muted }}>{entry.name}:</span>
          <span className="font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {mode === 'percent' ? formatPercent(entry.value) : formatINR(entry.value)}
          </span>
        </p>
      ))}
    </div>
  );
}

// ─── Card wrapper with loading / empty / error states ────────────────────────

export function ChartCard({ title, subtitle, loading, error, empty, onRetry, height = 280, children, action }) {
  const { t } = useTranslation();
  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{ background: '#FFFFFF', borderColor: ANALYTICS_PALETTE.line }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b"
        style={{ borderColor: ANALYTICS_PALETTE.line }}
      >
        <div>
          <h3 className="text-[15px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {title}
          </h3>
          {subtitle && (
            <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
              {subtitle}
            </p>
          )}
        </div>
        {action}
      </div>

      <div className="px-3 sm:px-4 py-4" style={{ height }}>
        {loading ? (
          <div className="h-full w-full rounded-xl bg-stone-100 animate-pulse" />
        ) : error ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2">
            <AlertTriangle size={26} color={ANALYTICS_PALETTE.danger} />
            <p className="text-[13px] font-medium" style={{ color: ANALYTICS_PALETTE.darkText }}>
              {t('analytics.chartError')}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="text-[12px] font-semibold underline"
                style={{ color: ANALYTICS_PALETTE.deepEmerald }}
              >
                {t('analytics.retry')}
              </button>
            )}
          </div>
        ) : empty ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2">
            <Inbox size={26} color={ANALYTICS_PALETTE.muted} />
            <p className="text-[13px] font-medium" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('analytics.chartEmpty')}
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {children}
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

const AXIS_PROPS = {
  stroke: CHART_COLORS.axis,
  fontSize: 11,
  tickLine: false,
  axisLine: false,
};

// ─── 1. Monthly Credit vs Payment ────────────────────────────────────────────

export function MonthlyCreditPaymentChart({ data }) {
  const { t } = useTranslation();
  return (
    <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
      <XAxis dataKey="label" {...AXIS_PROPS} minTickGap={16} />
      <YAxis {...AXIS_PROPS} tickFormatter={formatCompactINR} width={56} />
      <Tooltip content={<ChartTooltip mode="money" />} cursor={{ fill: 'rgba(6,78,59,0.05)' }} />
      <Legend wrapperStyle={{ fontSize: 12 }} />
      <Bar dataKey="credit" name={t('analytics.seriesCredit')} fill={CHART_COLORS.credit} radius={[4, 4, 0, 0]} maxBarSize={28} />
      <Bar dataKey="payments" name={t('analytics.seriesPayments')} fill={CHART_COLORS.payments} radius={[4, 4, 0, 0]} maxBarSize={28} />
    </BarChart>
  );
}

// ─── 2. Daily Collection Trend ───────────────────────────────────────────────

export function DailyCollectionChart({ data }) {
  const { t } = useTranslation();
  return (
    <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id="dailyPayments" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CHART_COLORS.payments} stopOpacity={0.5} />
          <stop offset="100%" stopColor={CHART_COLORS.payments} stopOpacity={0.05} />
        </linearGradient>
        <linearGradient id="dailyCredit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CHART_COLORS.credit} stopOpacity={0.35} />
          <stop offset="100%" stopColor={CHART_COLORS.credit} stopOpacity={0.05} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
      <XAxis dataKey="label" {...AXIS_PROPS} minTickGap={24} />
      <YAxis {...AXIS_PROPS} tickFormatter={formatCompactINR} width={56} />
      <Tooltip content={<ChartTooltip mode="money" />} />
      <Legend wrapperStyle={{ fontSize: 12 }} />
      <Area
        type="monotone"
        dataKey="payments"
        name={t('analytics.seriesPayments')}
        stroke={CHART_COLORS.payments}
        strokeWidth={2}
        fill="url(#dailyPayments)"
      />
      <Area
        type="monotone"
        dataKey="credit"
        name={t('analytics.seriesCredit')}
        stroke={CHART_COLORS.credit}
        strokeWidth={2}
        fill="url(#dailyCredit)"
      />
    </AreaChart>
  );
}

// ─── 3. Monthly Outstanding Trend ────────────────────────────────────────────

export function OutstandingTrendChart({ data }) {
  const { t } = useTranslation();
  return (
    <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id="outstandingFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CHART_COLORS.outstanding} stopOpacity={0.45} />
          <stop offset="100%" stopColor={CHART_COLORS.outstanding} stopOpacity={0.04} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
      <XAxis dataKey="label" {...AXIS_PROPS} minTickGap={16} />
      <YAxis {...AXIS_PROPS} tickFormatter={formatCompactINR} width={56} />
      <Tooltip content={<ChartTooltip mode="money" />} />
      <Area
        type="monotone"
        dataKey="outstanding"
        name={t('analytics.seriesOutstanding')}
        stroke={CHART_COLORS.outstanding}
        strokeWidth={2.5}
        fill="url(#outstandingFill)"
      />
    </AreaChart>
  );
}

// ─── 4. Payment Collection Rate ──────────────────────────────────────────────

export function CollectionRateChart({ data }) {
  const { t } = useTranslation();
  return (
    <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
      <XAxis dataKey="label" {...AXIS_PROPS} minTickGap={16} />
      <YAxis {...AXIS_PROPS} tickFormatter={(v) => `${v}%`} width={48} />
      <Tooltip content={<ChartTooltip mode="percent" />} />
      <Line
        type="monotone"
        dataKey="collectionRate"
        name={t('analytics.seriesCollectionRate')}
        stroke={CHART_COLORS.rate}
        strokeWidth={2.5}
        dot={{ r: 3, fill: CHART_COLORS.rate }}
        activeDot={{ r: 5 }}
      />
    </LineChart>
  );
}

// ─── 5. Credit Distribution (top customers by outstanding) ───────────────────

export function CreditDistributionChart({ data }) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  return (
    <PieChart>
      <Tooltip
        content={({ active, payload }) => {
          if (!active || !payload || !payload.length) return null;
          const p = payload[0];
          const share = total > 0 ? (p.value / total) * 100 : 0;
          return (
            <div className="rounded-xl border bg-white px-3 py-2 shadow-lg text-[12px]" style={{ borderColor: ANALYTICS_PALETTE.line }}>
              <p className="font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>{p.name}</p>
              <p style={{ color: ANALYTICS_PALETTE.muted }}>
                {formatINR(p.value)} · {formatPercent(share)}
              </p>
            </div>
          );
        }}
      />
      <Legend wrapperStyle={{ fontSize: 12 }} />
      <Pie
        data={data}
        dataKey="value"
        nameKey="name"
        cx="50%"
        cy="50%"
        innerRadius="52%"
        outerRadius="80%"
        paddingAngle={2}
      >
        {data.map((entry, index) => (
          <Cell key={entry.name} fill={pieColor(index)} />
        ))}
      </Pie>
    </PieChart>
  );
}

export { BarChart3 };
