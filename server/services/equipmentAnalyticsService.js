/**
 * Equipment Usage Analytics — aggregation service.
 *
 * DATA SOURCES (no new collections):
 *   • Bill.lines[]  → what was billed for each service (quantity, unit, lineTotal)
 *   • Service       → the service/equipment catalogue (name, unit, isEquipment)
 *
 * HOW EQUIPMENT IS IDENTIFIED
 * A "product" is sold by quantity (kg / litre / bottle / packet …) while
 * "equipment" is billed by USAGE — hours, days, trips, km or land area. KhataAI
 * therefore treats a Service as equipment when it is explicitly flagged
 * (`isEquipment: true`) OR when its billing unit is a usage unit. This matches
 * the way the built-in business templates are defined (e.g. a tractor business
 * bills Cultivator/Rotavator per hour, Truck Rental per day, Transport per trip).
 *
 * HOW OPERATING HOURS ARE DERIVED — nothing is fabricated
 * KhataAI does not run a separate machine-hour log, so there is no way to invent
 * operating hours out of thin air. Real, billable usage already exists in the
 * ledger though: when an equipment line is billed per hour, the billed
 * `quantity` *is* the number of operating hours. So:
 *
 *   • operatingHours = Σ billed quantity of hour-unit lines
 *   • operatingDays  = Σ billed quantity of day-unit lines  (kept separate —
 *                      a "day" is not converted to hours, which would invent data)
 *
 * If a business never bills equipment by the hour, `hoursDataAvailable` is false
 * and the UI explains which fields to capture (flag a service as equipment and
 * bill it with the `hour` unit).
 */
'use strict';
const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Service = require('../models/Service');
const { IST_TIMEZONE, monthLabel, enumerateMonths } = require('../utils/analyticsDate');

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const toObjId = (id) => new mongoose.Types.ObjectId(id);

/** Safe percentage change — never returns Infinity/NaN. */
const pctChange = (current, previous) => {
  const cur = round2(current);
  const prev = round2(previous);
  const delta = round2(cur - prev);
  if (prev === 0) {
    return { previous: prev, current: cur, delta, changePct: null, available: false, direction: cur === 0 ? 'flat' : 'up' };
  }
  const changePct = round2(((cur - prev) / Math.abs(prev)) * 100);
  return { previous: prev, current: cur, delta, changePct, available: true, direction: changePct > 0 ? 'up' : changePct < 0 ? 'down' : 'flat' };
};

// Units that mean "this line measures equipment usage" rather than a product sale.
const USAGE_UNITS = ['hour', 'day', 'trip', 'km', 'acre', 'bigha', 'hectare'];

const isEquipmentDoc = (service) =>
  Boolean(service?.isEquipment) || USAGE_UNITS.includes(service?.unit);

// ─── Aggregations ───────────────────────────────────────────────────────────

/** Per-service usage totals inside a window, split by unit semantics. */
const collectEquipmentStats = async (owner, start, end, scope = {}) => {
  const rows = await Bill.aggregate([
    { $match: { owner, ...scope, status: 'active', billDate: { $gte: start, $lte: end } } },
    { $unwind: '$lines' },
    {
      $group: {
        _id: '$lines.service',
        serviceName: { $last: '$lines.serviceName' },
        unit: { $last: '$lines.unit' },
        bookings: { $sum: 1 },
        revenue: { $sum: '$lines.lineTotal' },
        usageQuantity: { $sum: '$lines.quantity' },
        hourQuantity: {
          $sum: { $cond: [{ $eq: ['$lines.unit', 'hour'] }, '$lines.quantity', 0] },
        },
        dayQuantity: {
          $sum: { $cond: [{ $eq: ['$lines.unit', 'day'] }, '$lines.quantity', 0] },
        },
        bills: { $addToSet: '$_id' },
        lastUsed: { $max: '$billDate' },
      },
    },
    {
      $project: {
        serviceName: 1,
        unit: 1,
        bookings: 1,
        revenue: 1,
        usageQuantity: 1,
        hourQuantity: 1,
        dayQuantity: 1,
        lastUsed: 1,
        completedJobs: { $size: '$bills' },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
};

/** Operating hours / revenue / jobs grouped by month (IST) for the trend chart. */
const monthlyEquipmentTrend = async (owner, start, end, scope = {}) => {
  const rows = await Bill.aggregate([
    { $match: { owner, ...scope, status: 'active', billDate: { $gte: start, $lte: end } } },
    { $unwind: '$lines' },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$billDate', timezone: IST_TIMEZONE } },
        revenue: { $sum: '$lines.lineTotal' },
        operatingHours: {
          $sum: { $cond: [{ $eq: ['$lines.unit', 'hour'] }, '$lines.quantity', 0] },
        },
        bookings: { $sum: 1 },
      },
    },
  ]);
  const byKey = new Map(rows.map((r) => [r._id, r]));
  return enumerateMonths(start, end).map((key) => {
    const row = byKey.get(key);
    return {
      month: key,
      label: monthLabel(key),
      revenue: round2(row?.revenue || 0),
      operatingHours: round2(row?.operatingHours || 0),
      bookings: row?.bookings || 0,
    };
  });
};

// ─── Main entry point ───────────────────────────────────────────────────────

const getEquipmentAnalytics = async (ownerId, range, scope = {}) => {
  const owner = toObjId(ownerId);

  const [currentMap, previousMap, services, monthlyTrend] = await Promise.all([
    collectEquipmentStats(owner, range.start, range.end, scope),
    collectEquipmentStats(owner, range.previous.start, range.previous.end, scope),
    Service.find({ owner, ...scope }).select('name category brand unit isEquipment isActive').lean(),
    monthlyEquipmentTrend(owner, range.start, range.end, scope),
  ]);

  const metaById = new Map(services.map((s) => [String(s._id), s]));
  // Known services are classified from the catalogue; orphaned bill lines fall
  // back to their own billing unit.
  const isEquipmentId = (id, fallbackUnit) => {
    const meta = metaById.get(id);
    return meta ? isEquipmentDoc(meta) : USAGE_UNITS.includes(fallbackUnit);
  };

  // Only usage-billed lines count as equipment usage; product lines are ignored.
  const equipmentOnly = (map) => {
    const out = new Map();
    for (const [id, stat] of map) {
      if (isEquipmentId(id, stat.unit)) out.set(id, stat);
    }
    return out;
  };
  const current = equipmentOnly(currentMap);
  const previous = equipmentOnly(previousMap);

  const rowMap = new Map();
  const ensureRow = (id) => {
    if (rowMap.has(id)) return rowMap.get(id);
    const meta = metaById.get(id);
    const row = {
      _id: id,
      name: meta?.name || 'Unknown equipment',
      category: meta?.category || '',
      brand: meta?.brand || '',
      unit: meta?.unit || '',
      isEquipment: Boolean(meta?.isEquipment),
      isActive: meta ? meta.isActive !== false : false,
      operatingHours: 0,
      operatingDays: 0,
      usageQuantity: 0,
      bookings: 0,
      completedJobs: 0,
      rentalRevenue: 0,
      previousOperatingHours: 0,
      previousBookings: 0,
      previousRentalRevenue: 0,
      lastUsed: null,
    };
    rowMap.set(id, row);
    return row;
  };

  // Seed from the catalogue so idle equipment still appears.
  for (const s of services) {
    if (isEquipmentDoc(s)) ensureRow(String(s._id));
  }

  for (const [id, stat] of current) {
    const row = ensureRow(id);
    if (!metaById.has(id)) {
      row.name = stat.serviceName || row.name;
      row.unit = stat.unit || row.unit;
    }
    row.operatingHours = round2(stat.hourQuantity);
    row.operatingDays = round2(stat.dayQuantity);
    row.usageQuantity = round2(stat.usageQuantity);
    row.bookings = stat.bookings || 0;
    row.completedJobs = stat.completedJobs || 0;
    row.rentalRevenue = round2(stat.revenue);
    row.lastUsed = stat.lastUsed || null;
  }

  for (const [id, stat] of previous) {
    const row = ensureRow(id);
    if (!metaById.has(id)) {
      row.name = stat.serviceName || row.name;
      row.unit = stat.unit || row.unit;
    }
    row.previousOperatingHours = round2(stat.hourQuantity);
    row.previousBookings = stat.bookings || 0;
    row.previousRentalRevenue = round2(stat.revenue);
  }

  // ── Totals across the fleet (period) ──
  const totalOperatingHours = round2([...rowMap.values()].reduce((s, r) => s + r.operatingHours, 0));
  const totalOperatingDays = round2([...rowMap.values()].reduce((s, r) => s + r.operatingDays, 0));
  const totalBookings = [...rowMap.values()].reduce((s, r) => s + r.bookings, 0);
  const totalCompletedJobs = [...rowMap.values()].reduce((s, r) => s + r.completedJobs, 0);
  const totalRentalRevenue = round2([...rowMap.values()].reduce((s, r) => s + r.rentalRevenue, 0));
  const previousRentalRevenue = round2([...rowMap.values()].reduce((s, r) => s + r.previousRentalRevenue, 0));
  const previousOperatingHours = round2([...rowMap.values()].reduce((s, r) => s + r.previousOperatingHours, 0));

  const rows = [...rowMap.values()].map((r) => ({
    ...r,
    averageRevenuePerJob: r.completedJobs > 0 ? round2(r.rentalRevenue / r.completedJobs) : 0,
    // Share of the fleet's operating hours (0 when the business bills no hours).
    utilizationPct: totalOperatingHours > 0 ? round2((r.operatingHours / totalOperatingHours) * 100) : 0,
    idle: r.bookings === 0,
    growth: pctChange(r.rentalRevenue, r.previousRentalRevenue),
  }));

  const usedRows = rows.filter((r) => !r.idle);
  const byHoursDesc = [...usedRows].sort(
    (a, b) => b.operatingHours - a.operatingHours || b.bookings - a.bookings
  );
  const byHoursAsc = [...usedRows].sort(
    (a, b) => a.operatingHours - b.operatingHours || a.bookings - b.bookings
  );
  const byRevenueDesc = [...usedRows].sort((a, b) => b.rentalRevenue - a.rentalRevenue);
  const idleEquipment = rows.filter((r) => r.idle).sort((a, b) => a.name.localeCompare(b.name));

  const equipmentCount = rows.length;
  const activeEquipmentCount = usedRows.length;
  const hoursDataAvailable = totalOperatingHours > 0;

  const insights = {
    mostUsedEquipment: byHoursDesc[0]
      ? {
          id: byHoursDesc[0]._id,
          name: byHoursDesc[0].name,
          operatingHours: byHoursDesc[0].operatingHours,
          bookings: byHoursDesc[0].bookings,
        }
      : null,
    highestRevenueEquipment: byRevenueDesc[0]
      ? {
          id: byRevenueDesc[0]._id,
          name: byRevenueDesc[0].name,
          rentalRevenue: byRevenueDesc[0].rentalRevenue,
          operatingHours: byRevenueDesc[0].operatingHours,
        }
      : null,
    leastUsedEquipment: byHoursAsc[0]
      ? {
          id: byHoursAsc[0]._id,
          name: byHoursAsc[0].name,
          operatingHours: byHoursAsc[0].operatingHours,
          bookings: byHoursAsc[0].bookings,
        }
      : null,
    idleEquipmentNames: idleEquipment.slice(0, 5).map((r) => r.name),
    idleEquipmentCount: idleEquipment.length,
  };

  return {
    summary: {
      equipmentCount,
      activeEquipmentCount,
      idleEquipmentCount: idleEquipment.length,
      fleetUtilizationPct: equipmentCount > 0 ? round2((activeEquipmentCount / equipmentCount) * 100) : 0,
      totalOperatingHours,
      totalOperatingDays,
      totalBookings,
      totalCompletedJobs,
      totalRentalRevenue,
      averageRevenuePerJob: totalCompletedJobs > 0 ? round2(totalRentalRevenue / totalCompletedJobs) : 0,
      hoursDataAvailable,
      previousRentalRevenue,
      previousOperatingHours,
      growth: {
        revenue: pctChange(totalRentalRevenue, previousRentalRevenue),
        operatingHours: pctChange(totalOperatingHours, previousOperatingHours),
      },
    },
    equipment: [...rows].sort((a, b) => b.operatingHours - a.operatingHours || b.rentalRevenue - a.rentalRevenue),
    mostUsedEquipment: byHoursDesc.slice(0, 10),
    leastUsedEquipment: byHoursAsc.slice(0, 10),
    idleEquipment,
    utilization: [...usedRows].sort((a, b) => b.utilizationPct - a.utilizationPct),
    revenueByEquipment: byRevenueDesc.slice(0, 10),
    monthlyTrend,
    insights,
    hasData: totalBookings > 0,
  };
};

module.exports = { getEquipmentAnalytics, USAGE_UNITS };
