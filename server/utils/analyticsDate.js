/**
 * Date/range helpers for Day 8 analytics.
 *
 * All calendar boundaries are computed in Indian Standard Time (Asia/Kolkata)
 * to stay consistent with the rest of KhataAI (reminders, greetings, "today").
 * Grouping inside the MongoDB pipelines also uses timezone: 'Asia/Kolkata'.
 */
const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const IST_TIMEZONE = 'Asia/Kolkata';
const MAX_RANGE_DAYS = 366 * 5; // 5 years hard cap
const MAX_DAILY_POINTS = 400;

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const toDate = (value) => (value instanceof Date ? value : new Date(value));

const istStartOfDay = (value) => {
  const d = toDate(value);
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  return new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0, 0, 0) -
      IST_OFFSET_MS
  );
};

const istEndOfDay = (value) => new Date(istStartOfDay(value).getTime() + DAY_MS - 1);

const istParts = (value) => {
  const d = toDate(value);
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
  };
};

const istDateKey = (value) => {
  const { year, month, day } = istParts(value);
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const istMonthKey = (value) => {
  const { year, month } = istParts(value);
  return `${year}-${String(month + 1).padStart(2, '0')}`;
};

const monthLabel = (key) => {
  const [year, month] = String(key).split('-');
  const idx = Number(month) - 1;
  return `${MONTH_NAMES[idx] || month} ${year}`;
};

const dayLabel = (key) => {
  const [, month, day] = String(key).split('-');
  const idx = Number(month) - 1;
  return `${day} ${MONTH_NAMES[idx] || month}`;
};

/** Adds N calendar months in IST, clamping the day to the target month's length. */
const addMonthsToIST = (value, delta) => {
  const { year, month, day } = istParts(value);
  const base = new Date(Date.UTC(year, month + delta, 1));
  const targetYear = base.getUTCFullYear();
  const targetMonth = base.getUTCMonth();
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDay);
  return new Date(Date.UTC(targetYear, targetMonth, clampedDay, 0, 0, 0, 0) - IST_OFFSET_MS);
};

const isValidDateInput = (value) => {
  if (value === undefined || value === null || value === '') return false;
  const d = new Date(value);
  return !Number.isNaN(d.getTime());
};

/** Enumerates every month key (YYYY-MM, IST) touched by [start, end]. */
const enumerateMonths = (start, end) => {
  const out = [];
  const endKey = istMonthKey(end);
  let cursor = istStartOfDay(start);
  let guard = 0;
  while (guard < 600) {
    const key = istMonthKey(cursor);
    out.push(key);
    if (key === endKey) break;
    cursor = addMonthsToIST(cursor, 1);
    guard += 1;
  }
  return out;
};

/** Enumerates day keys (YYYY-MM-DD, IST) within [start, end], capped for safety. */
const enumerateDays = (start, end) => {
  const days = [];
  const endTime = istStartOfDay(end).getTime();
  let cursor = istStartOfDay(start);
  let guard = 0;
  while (cursor.getTime() <= endTime && guard < MAX_DAILY_POINTS) {
    days.push(istDateKey(cursor));
    cursor = new Date(cursor.getTime() + DAY_MS);
    guard += 1;
  }
  const truncated = guard >= MAX_DAILY_POINTS && cursor.getTime() <= endTime;
  return { days, truncated };
};

/**
 * Resolves a query into a concrete [start, end] IST range.
 * Accepts { range?: '7d'|'30d'|'3m'|'6m'|'year'|'custom', startDate?, endDate? }.
 * Returns { error } for invalid input, otherwise the resolved range.
 */
const resolveRange = (query = {}) => {
  const now = new Date();
  const rawRange = query.range !== undefined ? String(query.range).toLowerCase() : '';
  const hasCustomDates = Boolean(query.startDate || query.endDate);

  let start;
  let end;
  let preset;
  let label;

  if (rawRange === 'custom' || (rawRange === '' && hasCustomDates)) {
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
    const presetKey = rawRange || '30d';
    end = istEndOfDay(now);
    if (presetKey === '7d') {
      start = new Date(istStartOfDay(now).getTime() - 6 * DAY_MS);
      label = 'Last 7 days';
    } else if (presetKey === '30d') {
      start = new Date(istStartOfDay(now).getTime() - 29 * DAY_MS);
      label = 'Last 30 days';
    } else if (presetKey === '3m') {
      start = addMonthsToIST(istStartOfDay(now), -3);
      label = 'Last 3 months';
    } else if (presetKey === '6m') {
      start = addMonthsToIST(istStartOfDay(now), -6);
      label = 'Last 6 months';
    } else if (presetKey === 'year') {
      const { year } = istParts(now);
      start = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0) - IST_OFFSET_MS);
      label = `This year (${year})`;
    } else {
      return { error: 'Invalid range. Allowed values: 7d, 30d, 3m, 6m, year, custom.' };
    }
    preset = presetKey;
  }

  if (end.getTime() - start.getTime() > MAX_RANGE_DAYS * DAY_MS) {
    return { error: `Date range too large. Maximum span is ${MAX_RANGE_DAYS} days.` };
  }

  const days =
    Math.round((istStartOfDay(end).getTime() - istStartOfDay(start).getTime()) / DAY_MS) + 1;

  return {
    start,
    end,
    preset,
    label,
    days,
    startKey: istDateKey(start),
    endKey: istDateKey(end),
  };
};

/** Resolves { month?: 'YYYY-MM' } into that month's IST boundaries (defaults to current month). */
const resolveMonth = (query = {}) => {
  const now = new Date();
  let key = typeof query.month === 'string' ? query.month.trim() : '';
  if (key && !/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) {
    return { error: 'Invalid month. Use the format YYYY-MM.' };
  }
  if (!key) key = istMonthKey(now);
  const [year, month] = key.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0) - IST_OFFSET_MS);
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0) - IST_OFFSET_MS - 1);
  return {
    key,
    label: monthLabel(key),
    start,
    end,
    startKey: istDateKey(start),
    endKey: istDateKey(end),
  };
};

/** Serializes a resolved range for API responses (no raw Date leakage beyond ISO strings). */
const serializeRange = (range) => ({
  preset: range.preset,
  label: range.label,
  start: range.start.toISOString(),
  end: range.end.toISOString(),
  startKey: range.startKey,
  endKey: range.endKey,
  days: range.days,
});

module.exports = {
  IST_OFFSET_MS,
  DAY_MS,
  IST_TIMEZONE,
  MAX_RANGE_DAYS,
  MONTH_NAMES,
  istStartOfDay,
  istEndOfDay,
  istDateKey,
  istMonthKey,
  monthLabel,
  dayLabel,
  addMonthsToIST,
  enumerateMonths,
  enumerateDays,
  resolveRange,
  resolveMonth,
  serializeRange,
};
