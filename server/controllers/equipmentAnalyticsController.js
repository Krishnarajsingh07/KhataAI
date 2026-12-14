/**
 * Equipment Usage Analytics — HTTP controller.
 *
 * Runs behind the `protect` JWT middleware, scopes every query to
 * req.user._id (owner-level isolation) and returns a consistent envelope.
 */
'use strict';
const mongoose = require('mongoose');
const {
  resolveReportingRange,
  serializeReportingRange,
} = require('../utils/reportingRange');
const equipmentAnalyticsService = require('../services/equipmentAnalyticsService');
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

// ─── GET /api/equipment-analytics/analytics ─────────────────────────────────
const getEquipmentAnalytics = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const range = resolveReportingRange(req.query);
    if (range.error) {
      return res.status(400).json({ success: false, message: range.error });
    }

    const data = await equipmentAnalyticsService.getEquipmentAnalytics(
      req.user._id,
      range,
      businessFilter(req)
    );
    return res.status(200).json({
      success: true,
      range: serializeReportingRange(range),
      ...data,
    });
  } catch (err) {
    return handleError(res, 'getEquipmentAnalytics', err);
  }
};

module.exports = { getEquipmentAnalytics };
