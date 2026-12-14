import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ANALYTICS_PALETTE,
  CHART_COLORS,
  formatCompactINR,
  pieColor,
} from '../../utils/analytics';
import { formatINR } from '../../utils/transactions';

// Charts are rendered inside the shared <ChartCard/> wrapper, so these
// components only produce the Recharts tree. Data comes straight from the
// inventory aggregation (category/brand rows carry `quantity` + `value`).

const AXIS = {
  stroke: CHART_COLORS.axis,
  fontSize: 11,
  tickLine: false,
  axisLine: false,
};

const numberFmt = (v) => Number(v || 0).toLocaleString('en-IN');
const truncate = (value) => {
  const s = String(value ?? '');
  return s.length > 16 ? `${s.slice(0, 15)}…` : s;
};

function InvTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  const heading = label || payload[0]?.payload?.name;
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
            {entry.dataKey === 'value' || entry.dataKey === 'purchaseValue'
              ? formatINR(entry.value)
              : numberFmt(entry.value)}
          </span>
        </p>
      ))}
    </div>
  );
}

/** Horizontal bars for category-wise / brand-wise stock (value by default). */
export function StockBreakdownBarChart({ data, dataKey = 'value', name, colors = true }) {
  return (
    <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 6, bottom: 4 }}>
      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} horizontal={false} />
      <XAxis
        type="number"
        {...AXIS}
        tickFormatter={dataKey === 'value' ? formatCompactINR : undefined}
      />
      <YAxis type="category" dataKey="name" {...AXIS} width={124} tickFormatter={truncate} />
      <Tooltip content={<InvTooltip />} cursor={{ fill: 'rgba(6,78,59,0.05)' }} />
      <Bar dataKey={dataKey} name={name} radius={[0, 4, 4, 0]} maxBarSize={22}>
        {data.map((entry, index) => (
          <Cell key={entry.name || index} fill={colors ? pieColor(index) : CHART_COLORS.credit} />
        ))}
      </Bar>
    </BarChart>
  );
}

/** Monthly inbound vs outbound with a net line. */
export function MonthlyMovementChart({ data, inboundName, outboundName, netName }) {
  return (
    <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
      <XAxis dataKey="label" {...AXIS} minTickGap={8} />
      <YAxis {...AXIS} width={48} tickFormatter={numberFmt} />
      <Tooltip content={<InvTooltip />} cursor={{ fill: 'rgba(6,78,59,0.05)' }} />
      <Legend wrapperStyle={{ fontSize: 11.5 }} />
      <Bar dataKey="inbound" name={inboundName} fill={ANALYTICS_PALETTE.deepEmerald} radius={[4, 4, 0, 0]} maxBarSize={26} />
      <Bar dataKey="outbound" name={outboundName} fill={ANALYTICS_PALETTE.champagneGold} radius={[4, 4, 0, 0]} maxBarSize={26} />
      <Line type="monotone" dataKey="net" name={netName} stroke="#4338CA" strokeWidth={2} dot={false} />
    </ComposedChart>
  );
}

/** Grouped horizontal bars: inbound vs outbound per product. */
export function MovementByProductChart({ data, inboundName, outboundName }) {
  return (
    <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 6, bottom: 4 }} barGap={2}>
      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} horizontal={false} />
      <XAxis type="number" {...AXIS} />
      <YAxis type="category" dataKey="name" {...AXIS} width={124} tickFormatter={truncate} />
      <Tooltip content={<InvTooltip />} cursor={{ fill: 'rgba(6,78,59,0.05)' }} />
      <Legend wrapperStyle={{ fontSize: 11.5 }} />
      <Bar dataKey="inbound" name={inboundName} fill={ANALYTICS_PALETTE.deepEmerald} radius={[0, 3, 3, 0]} maxBarSize={12} />
      <Bar dataKey="outbound" name={outboundName} fill={ANALYTICS_PALETTE.champagneGold} radius={[0, 3, 3, 0]} maxBarSize={12} />
    </BarChart>
  );
}
