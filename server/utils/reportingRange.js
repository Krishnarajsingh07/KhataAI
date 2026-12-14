/**
 * Reporting-range helper for Product Sales & Equipment analytics.
 *
 * Extends the Day-8 analytics presets (7d/30d/3m/6m/year) with the business
 * friendly windows required by the Product Sales Analytics spec:
 *   today · yesterday · week (This Week) · month (This Month) · lastMonth ·
 *   3m · 6m · year (This Year) · custom
 *
 * Calendar boundaries are computed in IST (Asia/Kolkata) exactly like
 * utils/analyticsDate.js so "today" / "this month" match the rest of KhataAI.
 * Every resolved range also carries the immediately-preceding window of equal
 * length so growth percentages can be derived honestly (never fabricated).
 */
const {
  IST_OFFSET_MS,
  DAY_MS,
  MAX_RANGE_DAYS,
  istStartOfDay,
  istEndOfDay,
  istDateKey,
  istMonthKey,
  monthLabel,
  addMonthsToIST,
} = require('./analyticsDate');

const REPORT_PRESETS = [
  'today',
  'yesterday',
  'week',
  'month',
  'lastMonth',
  '3m',
  '6m',
  'year',
  'custom',
];
const DEFAULT_PRESET = 'month';

const isValidDateInput = (value) => {
  if (value === undefined || value === null || value === '') return false;
  const d = new Date(value);
  return !Number.isNaN(d.getTime());
};

const istStartOfMonth = (value) => {
  const shifted = new Date(istStartOfDay(value).getTime() + IST_OFFSET_MS);
  return new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), 1, 0, 0, 0, 0) - IST_OFFSET_MS
  );
};

/** Monday-based start of the IST week containing `value`. */
const istStartOfWeek = (value) => {
  const start = istStartOfDay(value);
  const shifted = new Date(start.getTime() + IST_OFFSET_MS);
  const dow = (shifted.getUTCDay() + 6) % 7; // Mon = 0 … Sun = 6
  return new Date(start.getTime() - dow * DAY_MS);
};

const dayCount = (start, end) =>
  Math.round((istStartOfDay(end).getTime() - istStartOfDay(start).getTime()) / DAY_MS) + 1;

/** The equal-length window immediately preceding [start, end]. */
const previousWindow = (start, end) => {
  const days = dayCount(start, end);
  const endOfPrev = new Date(istStartOfDay(start).getTime() - 1);
  const startOfPrev = new Date(istStartOfDay(start).getTime() - days * DAY_MS);
  return { start: startOfPrev, end: endOfPrev, days };
};

/**
 * Resolves a query into a concrete IST range.
 * Accepts { range?, startDate?, endDate? }.
 * Returns { error } on invalid input, otherwise the resolved range.
 */
const resolveReportingRange = (query = {}) => {
  const now = new Date();
  const raw = query.range !== undefined ? String(query.range).toLowerCase().trim() : '';
  const hasCustomDates = Boolean(query.startDate || query.endDate);

  let start;
  let end;
  let preset;
  let label;

  if (raw === 'custom' || (raw === '' && hasCustomDates)) {
    if (!query.startDate || !query.endDate) {
      return { error: 'Both startDate and endDate are required for a custom range.' };
    }
    if (!isValidDateInput(query.startDate) || !isValidDateInput(query.endDate)) {
      return { error: 'Invalid date range. Please provide valid ISO dates.' };
    }
    start = istStartOfDay(query.startDate);
    end = istEndOfDay(query.endDate);
    if (start.getTime() > end.getTime()) {
      return { error: 'startDate must be on or before endDate.' };
    }
    preset = 'custom';
    label = `${istDateKey(start)} to ${istDateKey(end)}`;
  } else {
    const key = raw || DEFAULT_PRESET;
    const canonical = REPORT_PRESETS.find((p) => p.toLowerCase() === key.toLowerCase());
    if (!canonical || canonical === 'custom') {
      return { error: `Invalid range. Allowed values: ${REPORT_PRESETS.filter((p) => p !== 'custom').join(', ')}, custom.` };
    }
    preset = canonical;
    const todayStart = istStartOfDay(now);

    if (canonical === 'today') {
      start = todayStart;
      end = istEndOfDay(now);
      label = 'Today';
    } else if (canonical === 'yesterday') {
      start = new Date(todayStart.getTime() - DAY_MS);
      end = istEndOfDay(start);
      label = 'Yesterday';
    } else if (canonical === 'week') {
      start = istStartOfWeek(now);
      end = istEndOfDay(now);
      label = 'This week';
    } else if (canonical === 'month') {
      start = istStartOfMonth(now);
      end = istEndOfDay(now);
      label = `This month (${monthLabel(istMonthKey(now))})`;
    } else if (canonical === 'lastMonth') {
      const monthStart = istStartOfMonth(now);
      start = addMonthsToIST(monthStart, -1);
      end = new Date(monthStart.getTime() - 1);
      label = `Last month (${monthLabel(istMonthKey(start))})`;
    } else if (canonical === '3m') {
      start = addMonthsToIST(todayStart, -3);
      end = istEndOfDay(now);
      label = 'Last 3 months';
    } else if (canonical === '6m') {
      start = addMonthsToIST(todayStart, -6);
      end = istEndOfDay(now);
      label = 'Last 6 months';
    } else {
      // key === 'year'
      const shifted = new Date(todayStart.getTime() + IST_OFFSET_MS);
      const year = shifted.getUTCFullYear();
      start = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0) - IST_OFFSET_MS);
      end = istEndOfDay(now);
      label = `This year (${year})`;
    }
  }

  if (end.getTime() - start.getTime() > MAX_RANGE_DAYS * DAY_MS) {
    return { error: `Date range too large. Maximum span is ${MAX_RANGE_DAYS} days.` };
  }

  const days = dayCount(start, end);
  const prev = previousWindow(start, end);

  return {
    start,
    end,
    preset,
    label,
    days,
    startKey: istDateKey(start),
    endKey: istDateKey(end),
    previous: {
      start: prev.start,
      end: prev.end,
      days: prev.days,
      startKey: istDateKey(prev.start),
      endKey: istDateKey(prev.end),
      label: `${istDateKey(prev.start)} to ${istDateKey(prev.end)}`,
    },
  };
};

/** Serializes a resolved reporting range for API responses. */
const serializeReportingRange = (range) => ({
  preset: range.preset,
  label: range.label,
  start: range.start.toISOString(),
  end: range.end.toISOString(),
  startKey: range.startKey,
  endKey: range.endKey,
  days: range.days,
  previous: {
    label: range.previous.label,
    start: range.previous.start.toISOString(),
    end: range.previous.end.toISOString(),
    startKey: range.previous.startKey,
    endKey: range.previous.endKey,
    days: range.previous.days,
  },
});

module.exports = {
  REPORT_PRESETS,
  DEFAULT_PRESET,
  resolveReportingRange,
  serializeReportingRange,
};
