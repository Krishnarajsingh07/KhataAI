/**
 * Day 8 — Analytics & report endpoints.
 *
 * Every handler:
 *   • runs behind the `protect` JWT middleware (routes/analytics.js)
 *   • scopes every query to req.user._id (never trusts a client userId)
 *   • validates query params and returns a consistent response envelope
 *   • degrades safely on empty / zero datasets
 */
const mongoose = require('mongoose');
const {
  DAY_MS,
  resolveRange,
  resolveMonth,
  serializeRange,
  istMonthKey,
  addMonthsToIST,
  istStartOfDay,
} = require('../utils/analyticsDate');
const analyticsService = require('../services/analyticsService');
const exportService = require('../services/analyticsExportService');
const { businessFilter } = require('../middleware/businessScope');

const checkDB = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res
      .status(503)
      .json({ success: false, message: 'Database not connected. Please try again later.' });
    return false;
  }
  return true;
};

const handleError = (res, context, err) => {
  console.error(`${context} error:`, err.message);
  return res.status(500).json({ success: false, message: 'Internal server error.' });
};

/** Resolves the range or sends a 400 response. Returns null when invalid. */
const resolveOrFail = (req, res) => {
  const resolved = resolveRange(req.query);
  if (resolved.error) {
    res.status(400).json({ success: false, message: resolved.error });
    return null;
  }
  return resolved;
};

const daysBetween = (start, end) =>
  Math.round((istStartOfDay(end).getTime() - istStartOfDay(start).getTime()) / DAY_MS) + 1;

// ─── GET /api/analytics/overview ────────────────────────────────────────────
const getOverview = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const range = resolveOrFail(req, res);
    if (!range) return;

    const overview = await analyticsService.getOverview(req.user._id, range, businessFilter(req));
    return res.status(200).json({
      success: true,
      range: serializeRange(range),
      overview,
    });
  } catch (err) {
    return handleError(res, 'getAnalyticsOverview', err);
  }
};

// ─── GET /api/analytics/monthly ─────────────────────────────────────────────
const getMonthly = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const range = resolveOrFail(req, res);
    if (!range) return;

    const data = await analyticsService.getMonthly(req.user._id, range, businessFilter(req));
    return res.status(200).json({
      success: true,
      range: serializeRange(range),
      ...data,
    });
  } catch (err) {
    return handleError(res, 'getAnalyticsMonthly', err);
  }
};

// ─── GET /api/analytics/daily ───────────────────────────────────────────────
const getDaily = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const range = resolveOrFail(req, res);
    if (!range) return;

    const data = await analyticsService.getDaily(req.user._id, range, businessFilter(req));
    return res.status(200).json({
      success: true,
      range: serializeRange(range),
      ...data,
    });
  } catch (err) {
    return handleError(res, 'getAnalyticsDaily', err);
  }
};

// ─── GET /api/analytics/customers ───────────────────────────────────────────
const getCustomers = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const range = resolveOrFail(req, res);
    if (!range) return;

    const data = await analyticsService.getCustomers(req.user._id, range, businessFilter(req));
    return res.status(200).json({
      success: true,
      range: serializeRange(range),
      ...data,
    });
  } catch (err) {
    return handleError(res, 'getAnalyticsCustomers', err);
  }
};

// ─── GET /api/analytics/collections ─────────────────────────────────────────
const getCollections = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const range = resolveOrFail(req, res);
    if (!range) return;

    const data = await analyticsService.getCollections(req.user._id, range, businessFilter(req));
    return res.status(200).json({
      success: true,
      range: serializeRange(range),
      ...data,
    });
  } catch (err) {
    return handleError(res, 'getAnalyticsCollections', err);
  }
};

// ─── GET /api/analytics/reports ─────────────────────────────────────────────
const getReports = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const monthInfo = resolveMonth(req.query);
    if (monthInfo.error) {
      return res.status(400).json({ success: false, message: monthInfo.error });
    }
    monthInfo.days = daysBetween(monthInfo.start, monthInfo.end);

    const prevStart = addMonthsToIST(monthInfo.start, -1);
    const prevMonthInfo = {
      key: istMonthKey(prevStart),
      label: resolveMonth({ month: istMonthKey(prevStart) }).label,
      start: prevStart,
      end: new Date(monthInfo.start.getTime() - 1),
      days: daysBetween(prevStart, new Date(monthInfo.start.getTime() - 1)),
    };

    const [data, availableMonths] = await Promise.all([
      analyticsService.getReport(req.user._id, monthInfo, prevMonthInfo, businessFilter(req)),
      analyticsService.getAvailableMonths(req.user._id, businessFilter(req)),
    ]);

    return res.status(200).json({
      success: true,
      month: {
        key: monthInfo.key,
        label: monthInfo.label,
        start: monthInfo.start.toISOString(),
        end: monthInfo.end.toISOString(),
        days: monthInfo.days,
      },
      ...data,
      availableMonths,
    });
  } catch (err) {
    return handleError(res, 'getAnalyticsReports', err);
  }
};

// ─── Exports ────────────────────────────────────────────────────────────────
const safeFilename = (base, ext) => `${base}.${ext}`;

const sendCsv = (res, filename, content) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(content);
};

const sendPdf = (res, filename, buffer) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(buffer);
};

// GET /api/analytics/export/transactions
const exportTransactionsCsv = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const range = resolveOrFail(req, res);
    if (!range) return;

    const transactions = await analyticsService.getTransactionRows(
      req.user._id,
      range,
      businessFilter(req)
    );
    const csv = exportService.buildTransactionsCsv(transactions);
    return sendCsv(res, safeFilename(`khataai-transactions-${range.startKey}_${range.endKey}`, 'csv'), csv);
  } catch (err) {
    return handleError(res, 'exportTransactionsCsv', err);
  }
};

// GET /api/analytics/export/monthly
const exportMonthlyCsv = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const range = resolveOrFail(req, res);
    if (!range) return;

    const { months } = await analyticsService.getMonthly(req.user._id, range, businessFilter(req));
    const csv = exportService.buildMonthlySummaryCsv(months);
    return sendCsv(res, safeFilename(`khataai-monthly-summary-${range.startKey}_${range.endKey}`, 'csv'), csv);
  } catch (err) {
    return handleError(res, 'exportMonthlyCsv', err);
  }
};

// GET /api/analytics/export/report
const exportReportPdf = async (req, res) => {
  try {
    if (!checkDB(res)) return;
    const range = resolveOrFail(req, res);
    if (!range) return;

    const [overview, monthly, collections, customers] = await Promise.all([
      analyticsService.getOverview(req.user._id, range, businessFilter(req)),
      analyticsService.getMonthly(req.user._id, range, businessFilter(req)),
      analyticsService.getCollections(req.user._id, range, businessFilter(req)),
      analyticsService.getCustomers(req.user._id, range, businessFilter(req)),
    ]);

    const buffer = await exportService.buildReportPdf({
      ownerName: req.user.name,
      ownerEmail: req.user.email,
      rangeLabel: range.label,
      generatedAt: new Date(),
      overview,
      monthly,
      collections,
      customers,
    });

    return sendPdf(
      res,
      safeFilename(`khataai-report-${range.startKey}_${range.endKey}`, 'pdf'),
      buffer
    );
  } catch (err) {
    return handleError(res, 'exportReportPdf', err);
  }
};

module.exports = {
  getOverview,
  getMonthly,
  getDaily,
  getCustomers,
  getCollections,
  getReports,
  exportTransactionsCsv,
  exportMonthlyCsv,
  exportReportPdf,
};
