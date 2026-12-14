import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatINR } from '../../utils/transactions';
import {
  ANALYTICS_PALETTE,
  CHART_COLORS,
  formatCompactINR,
  formatPercent,
  pieColor,
} from '../../utils/analytics';

// Charts are rendered inside the shared <ChartCard/> wrapper (from
// components/analytics/AnalyticsCharts), so these components only produce the
// Recharts tree — data comes straight from the product-sales aggregation.

const AXIS = {
  stroke: CHART_COLORS.axis,
  fontSize: 11,
  tickLine: false,
  axisLine: false,
};

const numberFmt = (v) => Number(v || 0).toLocaleString('en-IN');

function SalesTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  const heading = label ?? payload[0]?.payload?.name;
  return (
    <div
      className="rounded-xl border bg-white px-3 py-2 shadow-lg text-[12px]"
      style={{ borderColor: ANALYTICS_PALETTE.line }}
    >
      <p className="font-semibold mb-1" style={{ color: ANALYTICS_PALETTE.darkText }}>
        {heading}
      </p>
      {payload.map((entry) => (
        <p key={entry.dataKey || entry.name} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ background: entry.color }} />
          <span style={{ color: ANALYTICS_PALETTE.muted }}>{entry.name}:</span>
          <span className="font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {entry.dataKey === 'revenue' ? formatINR(entry.value) : numberFmt(entry.value)}
          </span>
        </p>
      ))}
    </div>
  );
}

const truncate = (value) => {
  const s = String(value ?? '');
  return s.length > 14 ? `${s.slice(0, 13)}…` : s;
};

/**
 * Generic product bar chart.
 * layout="vertical"  → horizontal bars (long product names)
 * layout="horizontal"→ vertical bars
 */
export function ProductBarChart({ data, dataKey = 'quantity', name, color = CHART_COLORS.credit, layout = 'vertical' }) {
  if (layout === 'vertical') {
    return (
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} horizontal={false} />
        <XAxis
          type="number"
          {...AXIS}
          tickFormatter={dataKey === 'revenue' ? formatCompactINR : undefined}
        />
        <YAxis type="category" dataKey="name" {...AXIS} width={116} tickFormatter={truncate} />
        <Tooltip content={<SalesTooltip />} cursor={{ fill: 'rgba(6,78,59,0.05)' }} />
        <Bar dataKey={dataKey} name={name} fill={color} radius={[0, 4, 4, 0]} maxBarSize={20} />
      </BarChart>
    );
  }

  return (
    <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
      <XAxis dataKey="name" {...AXIS} tickFormatter={truncate} minTickGap={8} interval={0} />
      <YAxis {...AXIS} tickFormatter={formatCompactINR} width={56} />
      <Tooltip content={<SalesTooltip />} cursor={{ fill: 'rgba(6,78,59,0.05)' }} />
      <Bar dataKey={dataKey} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={34} />
    </BarChart>
  );
}

/** Revenue-share donut for category / brand breakdowns. */
export function BreakdownPieChart({ data, nameKey, valueKey = 'revenue' }) {
  const total = data.reduce((sum, d) => sum + (Number(d[valueKey]) || 0), 0);
  return (
    <PieChart>
      <Tooltip
        content={({ active, payload }) => {
          if (!active || !payload || !payload.length) return null;
          const p = payload[0];
          const share = total > 0 ? (p.value / total) * 100 : 0;
          return (
            <div
              className="rounded-xl border bg-white px-3 py-2 shadow-lg text-[12px]"
              style={{ borderColor: ANALYTICS_PALETTE.line }}
            >
              <p className="font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                {p.payload?.[nameKey] ?? p.name}
              </p>
              <p style={{ color: ANALYTICS_PALETTE.muted }}>
                {formatINR(p.value)} · {formatPercent(share)}
              </p>
            </div>
          );
        }}
      />
      <Legend wrapperStyle={{ fontSize: 11 }} />
      <Pie
        data={data}
        dataKey="revenue"
        nameKey={nameKey}
        cx="50%"
        cy="50%"
        innerRadius="50%"
        outerRadius="78%"
        paddingAngle={2}
      >
        {data.map((entry, index) => (
          <Cell key={entry[nameKey]} fill={pieColor(index)} />
        ))}
      </Pie>
    </PieChart>
  );
}

/** Monthly sales trend — revenue line + quantity bars (dual axis). */
export function MonthlySalesTrendChart({ data, revenueName, quantityName }) {
  return (
    <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
      <XAxis dataKey="label" {...AXIS} minTickGap={12} />
      <YAxis yAxisId="left" {...AXIS} tickFormatter={formatCompactINR} width={58} />
      <YAxis yAxisId="right" orientation="right" {...AXIS} width={38} />
      <Tooltip content={<SalesTooltip />} />
      <Legend wrapperStyle={{ fontSize: 12 }} />
      <Bar
        yAxisId="right"
        dataKey="quantity"
        name={quantityName}
        fill={ANALYTICS_PALETTE.champagneGold}
        radius={[4, 4, 0, 0]}
        maxBarSize={26}
      />
      <Line
        yAxisId="left"
        type="monotone"
        dataKey="revenue"
        name={revenueName}
        stroke={CHART_COLORS.credit}
        strokeWidth={2.5}
        dot={{ r: 3, fill: CHART_COLORS.credit }}
        activeDot={{ r: 5 }}
      />
    </ComposedChart>
  );
}
