// Day 8 analytics design tokens + formatting helpers.
// Palette per the KhataAI brand brief.
// Values mirror the CSS custom properties defined in index.css (:root)
// so chart colors stay in sync with the design token system.
// Recharts cannot read CSS vars at render time, so we keep concrete values
// here — but each one is annotated with its source token.

export const ANALYTICS_PALETTE = {
  // Primary teal brand color — --primary / --token-teal
  deepEmerald:   '#0D9488',
  // Darker teal for hover / secondary series — --primary-hover
  darkEmerald:   '#0A7873',
  // Champagne gold accent — --gold-accent in index.css
  champagneGold: '#D4AF70',
  // Warm off-white background — --bg
  warmWhite:     '#FAFAF9',
  // Body text — --text
  darkText:      '#1C1917',
  // Muted text — --text-muted
  muted:         '#A8A29E',
  // Border / grid lines — --border (keep gridlines subtle)
  line:          '#E7E5E4',
  // Success soft tint — --token-success-soft
  emeraldSoft:   '#ECFDF5',
  // Warning soft tint — --token-warning-soft
  goldSoft:      '#FFFBEB',
  // Danger — --token-danger
  danger:        '#DC2626',
  // Info blue — --token-info
  info:          '#2563EB',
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
  // Source tokens mirror ANALYTICS_PALETTE — keep these in sync
  credit:      '#0D9488',  // --primary (teal)
  payments:    '#D4AF70',  // champagneGold accent
  outstanding: '#D97706',  // --warning
  rate:        '#0A7873',  // --primary-hover (darker teal)
  axis:        '#A8A29E',  // --text-muted
  grid:        '#E7E5E4',  // --border (subtler gridlines)
};

const PIE_COLORS = ['#0D9488', '#0A7873', '#D4AF70', '#D97706', '#4338CA', '#DC2626', '#6B7280'];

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
