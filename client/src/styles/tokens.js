/**
 * tokens.js — JS-side color references for Recharts (which cannot read CSS vars).
 *
 * Every value here MUST mirror the corresponding CSS custom property in
 * index.css. If you change a color, update BOTH places.
 *
 * Do not import this file into React component render paths for anything
 * other than Recharts series/axis config — use CSS vars everywhere else.
 */

export const CHART_COLORS = {
  primary:  '#4F46E5',   // --token-primary
  teal:     '#0D9488',   // --token-teal
  success:  '#059669',   // --token-success
  warning:  '#D97706',   // --token-warning
  danger:   '#DC2626',   // --token-danger
  info:     '#2563EB',   // --token-info
  muted:    '#9CA3AF',   // --token-subtle-fg
};

/** Series palette for multi-line / stacked charts */
export const SERIES_COLORS = [
  CHART_COLORS.primary,
  CHART_COLORS.teal,
  CHART_COLORS.success,
  CHART_COLORS.warning,
  CHART_COLORS.danger,
  CHART_COLORS.info,
];

/** Tooltip formatter — INR with Indian grouping */
export const fmtINRTooltip = (value) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value ?? 0);
