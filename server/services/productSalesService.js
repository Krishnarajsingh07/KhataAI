/**
 * Product Sales Analytics — aggregation service.
 *
 * DATA SOURCES (no new collections):
 *   • Bill.lines[]  → what was actually sold (quantity, lineTotal, unit)
 *   • Service       → product metadata (name, category, brand, isEquipment, unit)
 *
 * Every figure is derived from ACTIVE bills inside the resolved date range —
 * nothing is estimated or fabricated. Cost data is intentionally reported as
 * unavailable because KhataAI does not (yet) store a purchase/cost price; the
 * service therefore never invents a gross-profit number.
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
    return {
      previous: prev,
      current: cur,
      delta,
      changePct: null,
      available: false,
      direction: cur === 0 ? 'flat' : 'up',
    };
  }
  const changePct = round2(((cur - prev) / Math.abs(prev)) * 100);
  return {
    previous: prev,
    current: cur,
    delta,
    changePct,
    available: true,
    direction: changePct > 0 ? 'up' : changePct < 0 ? 'down' : 'flat',
  };
};

// ─── Aggregations ───────────────────────────────────────────────────────────

/** Per-product totals (quantity / revenue / distinct sales) inside a window. */
const collectLineStats = async (owner, start, end, scope = {}) => {
  const rows = await Bill.aggregate([
    { $match: { owner, ...scope, status: 'active', billDate: { $gte: start, $lte: end } } },
    { $unwind: '$lines' },
    {
      $group: {
        _id: '$lines.service',
        serviceName: { $last: '$lines.serviceName' },
        unit: { $last: '$lines.unit' },
        quantity: { $sum: '$lines.quantity' },
        revenue: { $sum: '$lines.lineTotal' },
        bills: { $addToSet: '$_id' },
        lastSold: { $max: '$billDate' },
      },
    },
    {
      $project: {
        serviceName: 1,
        unit: 1,
        quantity: 1,
        revenue: 1,
        lastSold: 1,
        salesCount: { $size: '$bills' },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
};

/** Revenue / quantity grouped by month (IST) for the trend chart. */
const monthlySalesTrend = async (owner, start, end, scope = {}) => {
  const rows = await Bill.aggregate([
    { $match: { owner, ...scope, status: 'active', billDate: { $gte: start, $lte: end } } },
    { $unwind: '$lines' },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$billDate', timezone: IST_TIMEZONE } },
        revenue: { $sum: '$lines.lineTotal' },
        quantity: { $sum: '$lines.quantity' },
        sales: { $sum: 1 },
        bills: { $addToSet: '$_id' },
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
      quantity: round2(row?.quantity || 0),
      sales: row?.bills?.length || 0,
    };
  });
};

const distinctBillCount = (owner, start, end, scope = {}) =>
  Bill.countDocuments({ owner, ...scope, status: 'active', billDate: { $gte: start, $lte: end } });

// ─── Breakdown helpers ──────────────────────────────────────────────────────

const buildBreakdown = (rows, keyName, keyOf, unknownLabel) => {
  const map = new Map();
  for (const row of rows) {
    const raw = keyOf(row);
    const key = raw && String(raw).trim() ? String(raw).trim() : unknownLabel;
    if (!map.has(key)) map.set(key, { [keyName]: key, revenue: 0, quantity: 0, sales: 0, products: 0 });
    const bucket = map.get(key);
    bucket.revenue = round2(bucket.revenue + row.revenue);
    bucket.quantity = round2(bucket.quantity + row.quantity);
    bucket.sales += row.salesCount;
    bucket.products += 1;
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue);
};

const UNCATEGORISED = 'Uncategorised';
const UNBRANDED = 'Unbranded';

// ─── Main entry point ───────────────────────────────────────────────────────

const getProductSalesAnalytics = async (ownerId, range, scope = {}) => {
  const owner = toObjId(ownerId);

  const [currentMap, previousMap, products, monthlyTrend, totalSales, previousTotalSales] =
    await Promise.all([
      collectLineStats(owner, range.start, range.end, scope),
      collectLineStats(owner, range.previous.start, range.previous.end, scope),
      Service.find({ owner, ...scope }).select('name category brand unit isEquipment isActive').lean(),
      monthlySalesTrend(owner, range.start, range.end, scope),
      distinctBillCount(owner, range.start, range.end, scope),
      distinctBillCount(owner, range.previous.start, range.previous.end, scope),
    ]);

  const productById = new Map(products.map((p) => [String(p._id), p]));

  // One row per product — seeded from the Service catalogue and enriched with
  // the period / previous-period sales. Bill lines whose Service document no
  // longer exists are still surfaced (using the name snapshot on the line).
  const rowMap = new Map();
  const ensureRow = (id) => {
    if (rowMap.has(id)) return rowMap.get(id);
    const meta = productById.get(id);
    const row = {
      _id: id,
      name: meta?.name || 'Unknown product',
      category: meta?.category || '',
      brand: meta?.brand || '',
      unit: meta?.unit || '',
      isEquipment: Boolean(meta?.isEquipment),
      isActive: meta ? meta.isActive !== false : false,
      quantity: 0,
      revenue: 0,
      salesCount: 0,
      previousQuantity: 0,
      previousRevenue: 0,
      previousSalesCount: 0,
      lastSold: null,
    };
    rowMap.set(id, row);
    return row;
  };

  for (const p of products) ensureRow(String(p._id));

  for (const [id, stat] of currentMap) {
    const row = ensureRow(id);
    if (!productById.has(id)) {
      row.name = stat.serviceName || row.name;
      row.unit = stat.unit || row.unit;
    }
    row.quantity = round2(stat.quantity);
    row.revenue = round2(stat.revenue);
    row.salesCount = stat.salesCount || 0;
    row.lastSold = stat.lastSold || null;
  }

  for (const [id, stat] of previousMap) {
    const row = ensureRow(id);
    if (!productById.has(id)) {
      row.name = stat.serviceName || row.name;
      row.unit = stat.unit || row.unit;
    }
    row.previousQuantity = round2(stat.quantity);
    row.previousRevenue = round2(stat.revenue);
    row.previousSalesCount = stat.salesCount || 0;
  }

  const hasSales = (r) => r.quantity > 0 || r.salesCount > 0;

  const rows = [...rowMap.values()].map((r) => {
    const averageSellingPrice = r.quantity > 0 ? round2(r.revenue / r.quantity) : 0;
    return {
      ...r,
      averageSellingPrice,
      growth: pctChange(r.quantity, r.previousQuantity),
      revenueGrowth: pctChange(r.revenue, r.previousRevenue),
      demand: r.quantity > 0 ? 'active' : 'none',
    };
  });

  const soldRows = rows.filter(hasSales);
  const byQuantityDesc = [...soldRows].sort((a, b) => b.quantity - a.quantity);
  const byQuantityAsc = [...soldRows].sort((a, b) => a.quantity - b.quantity);
  const byRevenueDesc = [...soldRows].sort((a, b) => b.revenue - a.revenue);

  const topProducts = byQuantityDesc.slice(0, 10);
  const leastProducts = byQuantityAsc.slice(0, 10);

  // Zero-sales: active catalogue products with no sales in the window.
  const zeroSalesProducts = rows
    .filter((r) => r.isActive && !hasSales(r))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Declining: sold in the previous window but fewer (or none) this window.
  const decliningProducts = rows
    .filter((r) => r.previousQuantity > 0 && r.quantity < r.previousQuantity)
    .sort((a, b) => (b.previousQuantity - b.quantity) - (a.previousQuantity - a.quantity));

  // ── Totals ──
  const totalQuantity = round2(rows.reduce((s, r) => s + r.quantity, 0));
  const totalRevenue = round2(rows.reduce((s, r) => s + r.revenue, 0));
  const prevTotalQuantity = round2(rows.reduce((s, r) => s + r.previousQuantity, 0));
  const prevTotalRevenue = round2(rows.reduce((s, r) => s + r.previousRevenue, 0));

  const categoryBreakdown = buildBreakdown(soldRows, 'category', (r) => r.category, UNCATEGORISED);
  const brandBreakdown = buildBreakdown(soldRows, 'brand', (r) => r.brand, UNBRANDED);

  // ── AI insights (all values come straight from the aggregation above) ──
  const lowestProduct = [...rows]
    .filter((r) => r.isActive)
    .sort((a, b) => a.quantity - b.quantity)[0];

  const insights = {
    topProduct: topProducts[0]
      ? { id: topProducts[0]._id, name: topProducts[0].name, quantity: topProducts[0].quantity, revenue: topProducts[0].revenue }
      : null,
    lowestProduct: lowestProduct
      ? { id: lowestProduct._id, name: lowestProduct.name, quantity: lowestProduct.quantity, revenue: lowestProduct.revenue }
      : null,
    highestRevenueProduct: byRevenueDesc[0]
      ? { id: byRevenueDesc[0]._id, name: byRevenueDesc[0].name, quantity: byRevenueDesc[0].quantity, revenue: byRevenueDesc[0].revenue }
      : null,
    decliningProducts: decliningProducts.slice(0, 5).map((r) => ({
      id: r._id,
      name: r.name,
      quantity: r.quantity,
      previousQuantity: r.previousQuantity,
      changePct: r.growth.changePct,
    })),
    // No stock ledger exists, so restock is demand-based: the period's best
    // sellers are the products most at risk of running out.
    restockProducts: topProducts.slice(0, 5).map((r) => ({
      id: r._id,
      name: r.name,
      quantity: r.quantity,
      unit: r.unit,
    })),
    restockBasis: 'demand',
  };

  return {
    summary: {
      totalQuantitySold: totalQuantity,
      totalRevenue,
      totalSales,
      previousTotalSales,
      uniqueProductsSold: soldRows.length,
      catalogueSize: rows.filter((r) => r.isActive).length,
      averageSellingPrice: totalQuantity > 0 ? round2(totalRevenue / totalQuantity) : 0,
      averageRevenuePerSale: totalSales > 0 ? round2(totalRevenue / totalSales) : 0,
      // Cost data is not stored yet → gross profit is reported as unavailable
      // rather than fabricated.
      costDataAvailable: false,
      purchaseCost: null,
      grossProfit: null,
      growth: {
        revenue: pctChange(totalRevenue, prevTotalRevenue),
        quantity: pctChange(totalQuantity, prevTotalQuantity),
        sales: pctChange(totalSales, previousTotalSales),
      },
    },
    topProducts,
    leastProducts,
    zeroSalesProducts,
    decliningProducts: decliningProducts.slice(0, 20),
    categoryBreakdown,
    brandBreakdown,
    monthlyTrend,
    insights,
    allProducts: [...rows].sort((a, b) => b.revenue - a.revenue),
    hasData: soldRows.length > 0,
  };
};

module.exports = { getProductSalesAnalytics };
