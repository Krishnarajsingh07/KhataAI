'use strict';
const mongoose = require('mongoose');
const Service = require('../models/Service');
const Bill = require('../models/Bill');
const StockMovement = require('../models/StockMovement');
const { IST_TIMEZONE, DAY_MS, monthLabel, enumerateMonths } = require('../utils/analyticsDate');

/**
 * Inventory Intelligence.
 *
 * Design rules (deliberate, to keep stock provably correct):
 *  1. `Service.stockQuantity` is a CACHE. It is only ever written here, and
 *     every write is paired with exactly one StockMovement row.
 *  2. Every movement carries a deterministic `dedupeKey` with a DB-level unique
 *     index, so a repeated bill/cancel/return can never move stock twice.
 *  3. Nothing is fabricated: a product counts as "valued" only when a cost
 *     price was actually captured, and the API reports how many products that
 *     covers so the UI can say so instead of inventing a number.
 *  4. Products are only touched when `trackInventory` is true (auto-enabled by
 *     a manual stock operation), so service businesses are unaffected.
 */

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const EXPIRY_ALERT_DAYS = 30;
const MOVING_LIST_LIMIT = 10;

/** Error with an HTTP status so controllers can map it without guessing. */
const stockError = (status, message, details) =>
  Object.assign(new Error(message), { status, details });

const unitLabelOf = (service) =>
  service.unit === 'custom' && service.customUnit ? service.customUnit : service.unit || '';

// ─────────────────────────────────────────────────────────────────────────────
// 1. LEDGER — the only writer of Service.stockQuantity
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Applies one stock movement and records its ledger row.
 * Returns { duplicate: true } when the dedupeKey was already applied, without
 * touching the balance again.
 */
const recordMovement = async ({
  owner,
  service,
  type,
  direction,
  quantity,
  unit = '',
  unitCost = 0,
  reason = '',
  supplier = '',
  supplierPhone = '',
  expiryDate = null,
  bill = null,
  customer = null,
  business = null,
  movementDate = new Date(),
  dedupeKey,
  session = null,
}) => {
  const qty = round2(quantity);
  if (!Number.isFinite(qty) || qty <= 0) throw stockError(400, 'Quantity must be greater than 0.');
  if (!dedupeKey) throw stockError(500, 'Stock movement is missing its dedupe key.');

  // Fast-path idempotency; the unique index below is the real guard.
  const already = await StockMovement.findOne({ owner, dedupeKey }).session(session);
  if (already) return { duplicate: true, movement: already };

  const doc = await Service.findOne({ _id: service._id, owner }).session(session);
  if (!doc) throw stockError(404, 'Product not found.');

  const isIn = direction === 'in';
  const available = round2(doc.stockQuantity || 0);
  if (!isIn && !doc.allowNegativeStock && available < qty) {
    throw stockError(
      409,
      `Insufficient stock for ${doc.name}: ${available} ${unitLabelOf(doc)} available, ${qty} required.`,
      {
        serviceId: String(doc._id),
        name: doc.name,
        available,
        required: qty,
        unit: unitLabelOf(doc),
      }
    );
  }

  doc.stockQuantity = round2(available + (isIn ? qty : -qty));
  doc.lastStockAt = movementDate;
  // A manual stock operation is an explicit opt-in to inventory tracking.
  if (type !== 'sale') doc.trackInventory = true;
  if (expiryDate) doc.expiryDate = new Date(expiryDate);
  if (supplier && type !== 'sale') doc.supplier = supplier;
  if (supplierPhone && type !== 'sale') doc.supplierPhone = supplierPhone;
  await doc.save({ session });

  const [movement] = await StockMovement.create(
    [
      {
        owner,
        business: business || doc.business || null,
        service: doc._id,
        serviceName: doc.name,
        type,
        direction,
        quantity: qty,
        unit: unit || unitLabelOf(doc),
        unitCost: round2(unitCost),
        totalCost: round2(round2(unitCost) * qty),
        balanceAfter: doc.stockQuantity,
        reason: typeof reason === 'string' ? reason.trim().slice(0, 300) : '',
        supplier: typeof supplier === 'string' ? supplier.trim().slice(0, 80) : '',
        supplierPhone: typeof supplierPhone === 'string' ? supplierPhone.trim().slice(0, 15) : '',
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        bill,
        customer,
        movementDate,
        dedupeKey,
      },
    ],
    session ? { session } : {}
  );

  return { duplicate: false, movement, service: doc };
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. BILLING INTEGRATION (runs inside the caller's transaction)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Deducts every tracked line of a freshly created bill.
 * Throws a 409 stockError when a product would go negative — because this runs
 * inside createBill's transaction the bill itself is rolled back too.
 */
const applyStockForBill = async ({ owner, bill, session = null }) => {
  const lines = bill.lines || [];
  if (!lines.length) return { applied: 0, skipped: 0 };

  const services = await Service.find({ _id: { $in: lines.map((l) => l.service) }, owner }).session(session);
  const byId = new Map(services.map((s) => [String(s._id), s]));

  let applied = 0;
  let skipped = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const svc = byId.get(String(lines[i].service));
    if (!svc || !svc.trackInventory) {
      skipped += 1; // not an inventory product (a service / equipment hour)
      continue;
    }
    const res = await recordMovement({
      owner,
      service: svc,
      type: 'sale',
      direction: 'out',
      quantity: lines[i].quantity,
      unit: lines[i].unit,
      unitCost: svc.costPrice || 0,
      reason: `Bill ${bill.invoiceNumber}`,
      bill: bill._id,
      customer: bill.customer,
      business: bill.business,
      movementDate: bill.billDate || new Date(),
      // Index-based key so a bill with the same product twice still works.
      dedupeKey: `sale:${bill._id}:${i}`,
      session,
    });
    if (!res.duplicate) applied += 1;
  }

  return { applied, skipped };
};

/**
 * Restores stock for a bill that was cancelled or deleted.
 * Only restores lines that were actually deducted (a matching 'sale' movement
 * exists), so stock is never credited twice or invented.
 */
const reverseStockForBill = async ({ owner, bill, session = null, type = 'bill_cancel' }) => {
  const lines = bill.lines || [];
  if (!lines.length) return { restored: 0 };

  const saleRows = await StockMovement.find({ owner, bill: bill._id, type: 'sale' })
    .select('dedupeKey')
    .session(session)
    .lean();
  const deducted = new Set(saleRows.map((m) => m.dedupeKey));

  const services = await Service.find({ _id: { $in: lines.map((l) => l.service) }, owner }).session(session);
  const byId = new Map(services.map((s) => [String(s._id), s]));

  let restored = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (!deducted.has(`sale:${bill._id}:${i}`)) continue;
    const svc = byId.get(String(lines[i].service));
    if (!svc) continue;
    const res = await recordMovement({
      owner,
      service: svc,
      type,
      direction: 'in',
      quantity: lines[i].quantity,
      unit: lines[i].unit,
      reason: `Bill ${bill.invoiceNumber} restored`,
      bill: bill._id,
      customer: bill.customer,
      business: bill.business,
      movementDate: new Date(),
      dedupeKey: `reverse:${bill._id}:${i}`,
      session,
    });
    if (!res.duplicate) restored += 1;
  }

  return { restored };
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. READ MODEL
// ─────────────────────────────────────────────────────────────────────────────

/** Quantity + revenue sold per product inside [start, end] (cancelled bills excluded). */
const salesInWindow = async (owner, start, end, scope = {}) => {
  const rows = await Bill.aggregate([
    { $match: { owner, ...scope, status: 'active', billDate: { $gte: start, $lte: end } } },
    { $unwind: '$lines' },
    {
      $group: {
        _id: '$lines.service',
        quantity: { $sum: '$lines.quantity' },
        revenue: { $sum: '$lines.lineTotal' },
        bills: { $addToSet: '$_id' },
        lastSoldAt: { $max: '$billDate' },
      },
    },
    { $project: { quantity: 1, revenue: 1, salesCount: { $size: '$bills' }, lastSoldAt: 1 } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
};

/** All-time last sale / lifetime quantity per product (for "unsold since"). */
const salesLifetime = async (owner, scope = {}) => {
  const rows = await Bill.aggregate([
    { $match: { owner, ...scope, status: 'active' } },
    { $unwind: '$lines' },
    {
      $group: {
        _id: '$lines.service',
        lastSoldAt: { $max: '$billDate' },
        lifetimeQuantity: { $sum: '$lines.quantity' },
      },
    },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
};

/**
 * Builds the per-product stock row used by the dashboard, the table and alerts.
 * `status`: out (<= 0) · low (<= minStockLevel) · ok.
 */
const buildProductRows = ({ products, windowMap, lifetimeMap }) => {
  const now = Date.now();
  return products.map((p) => {
    const w = windowMap.get(String(p._id)) || {};
    const life = lifetimeMap.get(String(p._id)) || {};
    const stockQuantity = round2(p.stockQuantity || 0);
    const minStockLevel = round2(p.minStockLevel || 0);
    const costPrice = round2(p.costPrice || 0);
    const lastSoldAt = w.lastSoldAt || life.lastSoldAt || null;

    return {
      _id: String(p._id),
      name: p.name,
      category: p.category || '',
      brand: p.brand || '',
      unit: unitLabelOf(p),
      supplier: p.supplier || '',
      supplierPhone: p.supplierPhone || '',
      trackInventory: Boolean(p.trackInventory),
      allowNegativeStock: Boolean(p.allowNegativeStock),
      isEquipment: Boolean(p.isEquipment),
      stockQuantity,
      minStockLevel,
      costPrice,
      hasCost: costPrice > 0,
      stockValue: round2(stockQuantity * costPrice),
      status: stockQuantity <= 0 ? 'out' : minStockLevel > 0 && stockQuantity <= minStockLevel ? 'low' : 'ok',
      // Movement inside the selected window.
      soldQuantity: round2(w.quantity || 0),
      soldRevenue: round2(w.revenue || 0),
      salesCount: w.salesCount || 0,
      lifetimeSoldQuantity: round2(life.lifetimeQuantity || 0),
      lastSoldAt,
      daysSinceLastSale: lastSoldAt ? Math.floor((now - new Date(lastSoldAt).getTime()) / DAY_MS) : null,
      expiryDate: p.expiryDate || null,
      lastStockAt: p.lastStockAt || null,
    };
  });
};

/** Loads tracked products and decorates them with sales + status. */
const loadProductRows = async (owner, start, end, scope = {}) => {
  const [products, windowMap, lifetimeMap] = await Promise.all([
    Service.find({ owner, ...scope, isActive: true, trackInventory: true }).sort({ name: 1 }).lean(),
    salesInWindow(owner, start, end, scope),
    salesLifetime(owner, scope),
  ]);
  return buildProductRows({ products, windowMap, lifetimeMap });
};

/**
 * Fast / slow / unsold classification.
 * Rule (exposed to the client as `basis`, never hidden): inside the selected
 * window a product is FAST when it sold at or above the average quantity of all
 * products that sold, SLOW when it sold below that average, UNSOLD when it sold
 * nothing. No product is ever classified from data that does not exist.
 */
const classifyMovement = (rows, windowDays) => {
  const sold = rows.filter((r) => r.soldQuantity > 0);
  const totalSold = round2(sold.reduce((sum, r) => sum + r.soldQuantity, 0));
  const average = sold.length ? round2(totalSold / sold.length) : 0;

  const fastMoving = sold
    .filter((r) => r.soldQuantity >= average)
    .sort((a, b) => b.soldQuantity - a.soldQuantity);
  const slowMoving = sold
    .filter((r) => r.soldQuantity < average)
    .sort((a, b) => a.soldQuantity - b.soldQuantity);
  const unsold = rows
    .filter((r) => r.soldQuantity === 0)
    .sort((a, b) => {
      if (a.lastSoldAt === null && b.lastSoldAt !== null) return -1;
      if (b.lastSoldAt === null && a.lastSoldAt !== null) return 1;
      return (b.daysSinceLastSale || 0) - (a.daysSinceLastSale || 0);
    });

  return {
    fastMoving,
    slowMoving,
    unsold,
    basis: {
      rule: 'average-quantity',
      windowDays,
      averageQuantity: average,
      soldProductCount: sold.length,
      totalSoldQuantity: totalSold,
    },
  };
};

/** Monthly in/out movement + purchase value, gap-filled over the window. */
const monthlyMovement = async (owner, start, end, scope = {}) => {
  const rows = await StockMovement.aggregate([
    { $match: { owner, ...scope, movementDate: { $gte: start, $lte: end } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$movementDate', timezone: IST_TIMEZONE } },
        inbound: { $sum: { $cond: [{ $eq: ['$direction', 'in'] }, '$quantity', 0] } },
        outbound: { $sum: { $cond: [{ $eq: ['$direction', 'out'] }, '$quantity', 0] } },
        purchaseValue: { $sum: { $cond: [{ $in: ['$type', ['purchase', 'opening']] }, '$totalCost', 0] } },
        movements: { $sum: 1 },
      },
    },
  ]);
  const byKey = new Map(rows.map((r) => [r._id, r]));

  return enumerateMonths(start, end).map((key) => {
    const r = byKey.get(key) || {};
    const inbound = round2(r.inbound || 0);
    const outbound = round2(r.outbound || 0);
    return {
      key,
      label: monthLabel(key),
      inbound,
      outbound,
      net: round2(inbound - outbound),
      purchaseValue: round2(r.purchaseValue || 0),
      movements: r.movements || 0,
    };
  });
};

/** Stock moved per product inside the window (top outbound first). */
const movementByProduct = async (owner, start, end, scope = {}) => {
  const rows = await StockMovement.aggregate([
    { $match: { owner, ...scope, movementDate: { $gte: start, $lte: end } } },
    {
      $group: {
        _id: '$service',
        name: { $last: '$serviceName' },
        inbound: { $sum: { $cond: [{ $eq: ['$direction', 'in'] }, '$quantity', 0] } },
        outbound: { $sum: { $cond: [{ $eq: ['$direction', 'out'] }, '$quantity', 0] } },
        movements: { $sum: 1 },
      },
    },
    { $project: { name: 1, inbound: 1, outbound: 1, movements: 1, net: { $subtract: ['$inbound', '$outbound'] } } },
    { $sort: { outbound: -1, inbound: -1 } },
    { $limit: MOVING_LIST_LIMIT },
  ]);
  return rows.map((r) => ({
    _id: String(r._id),
    name: r.name,
    inbound: round2(r.inbound),
    outbound: round2(r.outbound),
    net: round2(r.net),
    movements: r.movements,
  }));
};

const groupStockRows = (rows, keyName) => {
  const map = new Map();
  rows.forEach((r) => {
    const key = r[keyName] || '';
    const current = map.get(key) || { name: key, products: 0, quantity: 0, value: 0, soldQuantity: 0 };
    current.products += 1;
    current.quantity = round2(current.quantity + r.stockQuantity);
    current.value = round2(current.value + r.stockValue);
    current.soldQuantity = round2(current.soldQuantity + r.soldQuantity);
    map.set(key, current);
  });
  return [...map.values()].sort((a, b) => b.value - a.value || b.quantity - a.quantity);
};

const buildValuation = (rows) => {
  const valued = rows.filter((r) => r.hasCost);
  return {
    totalValue: round2(rows.reduce((s, r) => s + r.stockValue, 0)),
    totalQuantity: round2(rows.reduce((s, r) => s + r.stockQuantity, 0)),
    productCount: rows.length,
    valuedProductCount: valued.length,
    unpricedProductCount: rows.length - valued.length,
    basis: 'costPrice',
    topValueProducts: [...rows]
      .filter((r) => r.hasCost && r.stockQuantity > 0)
      .sort((a, b) => b.stockValue - a.stockValue)
      .slice(0, 5)
      .map((r) => ({ _id: r._id, name: r.name, unit: r.unit, stockQuantity: r.stockQuantity, stockValue: r.stockValue })),
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. PUBLIC PAYLOADS
// ─────────────────────────────────────────────────────────────────────────────

const buildSummary = (rows) => ({
  totalProducts: rows.length,
  totalQuantity: round2(rows.reduce((s, r) => s + r.stockQuantity, 0)),
  totalStockValue: round2(rows.reduce((s, r) => s + r.stockValue, 0)),
  valuedProductCount: rows.filter((r) => r.hasCost).length,
  unpricedProductCount: rows.filter((r) => !r.hasCost).length,
  lowStockCount: rows.filter((r) => r.status === 'low').length,
  outOfStockCount: rows.filter((r) => r.status === 'out').length,
  negativeStockCount: rows.filter((r) => r.stockQuantity < 0).length,
});

const buildAlerts = (rows) => {
  const now = Date.now();
  const horizon = now + EXPIRY_ALERT_DAYS * DAY_MS;

  const lowStock = rows
    .filter((r) => r.status === 'low')
    .map((r) => ({ ...pick(r), minStockLevel: r.minStockLevel, status: 'low' }));
  const outOfStock = rows.filter((r) => r.status === 'out').map(pick);
  const expiring = rows
    .filter((r) => r.expiryDate && new Date(r.expiryDate).getTime() >= now && new Date(r.expiryDate).getTime() <= horizon)
    .map((r) => ({ ...pick(r), expiryDate: r.expiryDate, daysToExpiry: Math.ceil((new Date(r.expiryDate).getTime() - now) / DAY_MS) }))
    .sort((a, b) => a.daysToExpiry - b.daysToExpiry);
  const expired = rows
    .filter((r) => r.expiryDate && new Date(r.expiryDate).getTime() < now)
    .map((r) => ({ ...pick(r), expiryDate: r.expiryDate, daysSinceExpiry: Math.floor((now - new Date(r.expiryDate).getTime()) / DAY_MS) }));

  // Restock suggestion is explainable: cover the bigger of "back to your
  // minimum" and "what you actually sold in the window".
  const restock = [...lowStock, ...outOfStock]
    .map((r) => {
      const needed = Math.max(round2(r.minStockLevel - r.stockQuantity), r.soldQuantity, 1);
      return {
        _id: r._id,
        name: r.name,
        unit: r.unit,
        status: r.status,
        stockQuantity: r.stockQuantity,
        minStockLevel: r.minStockLevel,
        soldQuantity: r.soldQuantity,
        suggestedQuantity: round2(needed),
        supplier: r.supplier,
        supplierPhone: r.supplierPhone,
      };
    })
    .sort((a, b) => b.soldQuantity - a.soldQuantity);

  return { lowStock, outOfStock, expiring, expired, restock, expiryAlertDays: EXPIRY_ALERT_DAYS };
};

const pick = (r) => ({
  _id: r._id,
  name: r.name,
  unit: r.unit,
  category: r.category,
  brand: r.brand,
  stockQuantity: r.stockQuantity,
  minStockLevel: r.minStockLevel,
  soldQuantity: r.soldQuantity,
  stockValue: r.stockValue,
  supplier: r.supplier,
  supplierPhone: r.supplierPhone,
});

/** AI-ready, record-based insights (never invents a stock figure). */
const buildInsights = (rows, alerts, previousWindowMap) => {
  const increasingDemand = rows
    .filter((r) => r.soldQuantity > 0)
    .map((r) => {
      const prev = round2((previousWindowMap.get(r._id) || {}).quantity || 0);
      const growthPct = prev > 0 ? round2(((r.soldQuantity - prev) / prev) * 100) : null;
      return { ...pick(r), previousSoldQuantity: prev, growthPct };
    })
    .filter((r) => r.previousSoldQuantity === 0 || (r.growthPct !== null && r.growthPct >= 20))
    .sort((a, b) => (b.growthPct ?? -1) - (a.growthPct ?? -1))
    .slice(0, 5);

  const unsold = alerts.unsoldSample || [];

  return {
    lowStock: alerts.lowStock.slice(0, 5),
    outOfStock: alerts.outOfStock.slice(0, 5),
    restock: alerts.restock.slice(0, 5),
    expiring: alerts.expiring.slice(0, 5),
    expired: alerts.expired.slice(0, 5),
    unsold,
    increasingDemand,
    highestStockValue: [...rows]
      .filter((r) => r.hasCost)
      .sort((a, b) => b.stockValue - a.stockValue)
      .slice(0, 3)
      .map(pick),
  };
};

/**
 * Dashboard + analytics payload for the selected window.
 */
const getOverview = async (owner, range, scope = {}) => {
  const { start, end, previous } = range;
  const [rows, prevWindow, monthly, byProduct] = await Promise.all([
    loadProductRows(owner, start, end, scope),
    previous ? salesInWindow(owner, previous.start, previous.end, scope) : Promise.resolve(new Map()),
    monthlyMovement(owner, start, end, scope),
    movementByProduct(owner, start, end, scope),
  ]);

  const classification = classifyMovement(rows, range.days);
  const alerts = buildAlerts(rows);
  alerts.unsoldSample = classification.unsold.slice(0, 5).map(pick);

  return {
    summary: {
      ...buildSummary(rows),
      fastMovingCount: classification.fastMoving.length,
      slowMovingCount: classification.slowMoving.length,
      unsoldCount: classification.unsold.length,
      expiringCount: alerts.expiring.length,
      expiredCount: alerts.expired.length,
    },
    alerts: {
      lowStock: alerts.lowStock,
      outOfStock: alerts.outOfStock,
      expiring: alerts.expiring,
      expired: alerts.expired,
      restock: alerts.restock,
      expiryAlertDays: alerts.expiryAlertDays,
    },
    insights: buildInsights(rows, alerts, prevWindow),
    analytics: {
      fastMoving: classification.fastMoving.slice(0, MOVING_LIST_LIMIT).map(pick),
      slowMoving: classification.slowMoving.slice(0, MOVING_LIST_LIMIT).map(pick),
      unsold: classification.unsold.slice(0, MOVING_LIST_LIMIT).map(pick),
      movingBasis: classification.basis,
      categoryWise: groupStockRows(rows, 'category'),
      brandWise: groupStockRows(rows, 'brand'),
      monthlyTrend: monthly,
      movementByProduct: byProduct,
      valuation: buildValuation(rows),
    },
    hasData: rows.length > 0,
  };
};

/** Product stock table rows (tracked products only). */
const getProductStock = async (owner, range, scope = {}) => {
  const rows = await loadProductRows(owner, range.start, range.end, scope);
  return { count: rows.length, products: rows, hasData: rows.length > 0 };
};

/** All active services — used by the "add stock" / settings pickers. */
const getCatalogue = async (owner, scope = {}) => {
  const rows = await Service.find({ owner, ...scope, isActive: true }).sort({ name: 1 }).lean();
  return {
    count: rows.length,
    services: rows.map((s) => ({
      _id: String(s._id),
      name: s.name,
      unit: unitLabelOf(s),
      category: s.category || '',
      brand: s.brand || '',
      rate: s.rate,
      trackInventory: Boolean(s.trackInventory),
      stockQuantity: round2(s.stockQuantity || 0),
      minStockLevel: round2(s.minStockLevel || 0),
      costPrice: round2(s.costPrice || 0),
      supplier: s.supplier || '',
      supplierPhone: s.supplierPhone || '',
      expiryDate: s.expiryDate || null,
      allowNegativeStock: Boolean(s.allowNegativeStock),
      isEquipment: Boolean(s.isEquipment),
    })),
  };
};

/** Paginated stock movement history. */
const getMovements = async (owner, { serviceId, type, start, end, page = 1, limit = 25 }, scope = {}) => {
  const filter = { owner, ...scope };
  if (serviceId) filter.service = serviceId;
  if (type) filter.type = type;
  if (start || end) {
    filter.movementDate = {};
    if (start) filter.movementDate.$gte = start;
    if (end) filter.movementDate.$lte = end;
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));

  const [movements, total] = await Promise.all([
    StockMovement.find(filter)
      .sort({ movementDate: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    StockMovement.countDocuments(filter),
  ]);

  return {
    count: movements.length,
    total,
    page: pageNum,
    totalPages: Math.max(1, Math.ceil(total / limitNum)),
    movements: movements.map(serializeMovement),
  };
};

/** Product-wise stock history: full ledger for one product + in/out totals. */
const getProductHistory = async (owner, serviceId, { page = 1, limit = 25 } = {}, scope = {}) => {
  const service = await Service.findOne({ _id: serviceId, owner, ...scope }).lean();
  if (!service) return { notFound: true };

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));

  const [movements, total, totals] = await Promise.all([
    StockMovement.find({ owner, ...scope, service: serviceId })
      .sort({ movementDate: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    StockMovement.countDocuments({ owner, ...scope, service: serviceId }),
    StockMovement.aggregate([
      { $match: { owner, ...scope, service: new mongoose.Types.ObjectId(String(serviceId)) } },
      {
        $group: {
          _id: null,
          inbound: { $sum: { $cond: [{ $eq: ['$direction', 'in'] }, '$quantity', 0] } },
          outbound: { $sum: { $cond: [{ $eq: ['$direction', 'out'] }, '$quantity', 0] } },
          purchaseValue: { $sum: { $cond: [{ $in: ['$type', ['purchase', 'opening']] }, '$totalCost', 0] } },
          movements: { $sum: 1 },
          firstMovementAt: { $min: '$movementDate' },
          lastMovementAt: { $max: '$movementDate' },
        },
      },
    ]),
  ]);

  const agg = totals[0] || {};
  return {
    product: {
      _id: String(service._id),
      name: service.name,
      unit: unitLabelOf(service),
      category: service.category || '',
      brand: service.brand || '',
      stockQuantity: round2(service.stockQuantity || 0),
      minStockLevel: round2(service.minStockLevel || 0),
      costPrice: round2(service.costPrice || 0),
      stockValue: round2((service.stockQuantity || 0) * (service.costPrice || 0)),
      supplier: service.supplier || '',
      supplierPhone: service.supplierPhone || '',
      expiryDate: service.expiryDate || null,
      trackInventory: Boolean(service.trackInventory),
      allowNegativeStock: Boolean(service.allowNegativeStock),
    },
    summary: {
      inbound: round2(agg.inbound || 0),
      outbound: round2(agg.outbound || 0),
      purchaseValue: round2(agg.purchaseValue || 0),
      movements: agg.movements || 0,
      firstMovementAt: agg.firstMovementAt || null,
      lastMovementAt: agg.lastMovementAt || null,
    },
    count: movements.length,
    total,
    page: pageNum,
    totalPages: Math.max(1, Math.ceil(total / limitNum)),
    movements: movements.map(serializeMovement),
  };
};

const serializeMovement = (m) => ({
  _id: String(m._id),
  serviceId: String(m.service),
  serviceName: m.serviceName,
  type: m.type,
  direction: m.direction,
  quantity: round2(m.quantity),
  unit: m.unit,
  unitCost: round2(m.unitCost),
  totalCost: round2(m.totalCost),
  balanceAfter: m.balanceAfter === null ? null : round2(m.balanceAfter),
  reason: m.reason || '',
  supplier: m.supplier || '',
  supplierPhone: m.supplierPhone || '',
  expiryDate: m.expiryDate || null,
  billId: m.bill ? String(m.bill) : null,
  movementDate: m.movementDate,
  createdAt: m.createdAt,
});

module.exports = {
  EXPIRY_ALERT_DAYS,
  recordMovement,
  applyStockForBill,
  reverseStockForBill,
  getOverview,
  getProductStock,
  getCatalogue,
  getMovements,
  getProductHistory,
};
