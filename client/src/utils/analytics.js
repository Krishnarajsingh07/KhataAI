// Day 8 analytics design tokens + formatting helpers.
// Palette per the KhataAI brand brief (kept local so the analytics page can
// adopt it without altering the rest of the application's styling).

export const ANALYTICS_PALETTE = {
  deepEmerald: '#064E3B',
  darkEmerald: '#022C22',
  champagneGold: '#D4AF70',
  warmWhite: '#FAFAF7',
  darkText: '#1F2937',
  muted: '#6B7280',
  line: '#E5E7EB',
  emeraldSoft: '#ECFDF5',
  goldSoft: '#FBF3E4',
  danger: '#DC2626',
};

// Labels live in the `analytics` translation namespace; components translate
// them with t() so the human-readable names follow the active language.
export const RANGE_PRESETS = [
  { value: '7d', labelKey: 'analytics.range7d' },
  { value: '30d', labelKey: 'analytics.range30d' },
  { value: '3m', labelKey: 'analytics.range3m' },
  { value: '6m', labelKey: 'analytics.range6m' },
  { value: 'year', labelKey: 'analytics.rangeYear' },
  { value: 'custom', labelKey: 'analytics.rangeCustom' },
];

// Reporting presets for the Product Sales / Equipment analytics modules.
// These map to the extended server-side resolver (utils/reportingRange.js) and
// must NOT be merged into RANGE_PRESETS above — the Day-8 analytics endpoints
// only understand the 6 original presets.
export const REPORT_RANGE_PRESETS = [
  { value: 'today', labelKey: 'productSales.rangeToday' },
  { value: 'yesterday', labelKey: 'productSales.rangeYesterday' },
  { value: 'week', labelKey: 'productSales.rangeWeek' },
  { value: 'month', labelKey: 'productSales.rangeMonth' },
  { value: 'lastMonth', labelKey: 'productSales.rangeLastMonth' },
  { value: '3m', labelKey: 'productSales.range3m' },
  { value: '6m', labelKey: 'productSales.range6m' },
  { value: 'year', labelKey: 'productSales.rangeYear' },
  { value: 'custom', labelKey: 'productSales.rangeCustom' },
];

export const CHART_COLORS = {
  credit: '#064E3B',
  payments: '#D4AF70',
  outstanding: '#B45309',
  rate: '#0F766E',
  axis: '#9CA3AF',
  grid: '#E5E7EB',
};

const PIE_COLORS = ['#064E3B', '#0F766E', '#D4AF70', '#B45309', '#4338CA', '#BE123C', '#475569'];

export const pieColor = (index) => PIE_COLORS[index % PIE_COLORS.length];

/** Compact Indian short-scale money for chart axes. */
export function formatCompactINR(amount) {
  const n = Number(amount) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}k`;
  return `${sign}₹${abs.toFixed(0)}`;
}

export function formatPercent(value, digits = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${n.toFixed(digits)}%`;
}

/** Builds the query params for a preset / custom range selection. */
export function buildRangeParams(preset, customStart, customEnd) {
  if (preset === 'custom') {
    return { range: 'custom', startDate: customStart, endDate: customEnd };
  }
  return { range: preset };
}

export function todayInputValue() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
