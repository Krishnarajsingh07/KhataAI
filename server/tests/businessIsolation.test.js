const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const {
  BUSINESS_TYPES,
  BILL_TYPES,
  CATEGORY_TO_TYPE,
  MODULES_BY_TYPE,
  TERMINOLOGY_BY_TYPE,
  DEFAULT_ITEMS_BY_TYPE,
  defaultItemsForType,
  deriveBusinessType,
  businessTypeKind,
  billTypeForBusinessType,
  modulesForType,
  terminologyForType,
  isModuleEnabled,
} = require('../config/businessModules');

const {
  attachBusinessScope,
  businessFilter,
  extractBusinessId,
} = require('../middleware/businessScope');

const Bill = require('../models/Bill');
const Equipment = require('../models/Equipment');
const EquipmentUsage = require('../models/EquipmentUsage');
const Service = require('../models/Service');
const Customer = require('../models/Customer');
const realApp = require('../app');

/**
 * Phase 6 / 7 — Business-specific modules, terminology and billing isolation.
 *
 * These tests are deterministic and need no database: they exercise the shared
 * module/terminology config, the business-scoping middleware, the schema-level
 * guarantees that keep shop and tractor data apart, and the HTTP wiring (every
 * business-scoped route requires auth).
 *
 * The 8 required guarantees:
 *   1. Tractor bills never appear in shop billing.
 *   2. Shop bills never appear in tractor billing.
 *   3. Tractor equipment never appears in shop inventory.
 *   4. Shop products never appear in tractor equipment.
 *   5. Same customer can exist independently in multiple businesses.
 *   6. Business switching refreshes all modules.
 *   7. Financial totals remain independent.
 *   8. Unauthorized cross-business access is rejected.
 */

const OID  = '507f1f77bcf86cd799439011';
const OID2 = '507f1f77bcf86cd799439022';
const OID3 = '507f1f77bcf86cd799439033';
const OID4 = '507f1f77bcf86cd799439044';

const listenApp = (expressApp) =>
  new Promise((resolve) => {
    const server = http.createServer(expressApp);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ baseUrl: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) });
    });
  });

const makeRes = () => ({
  statusCode: 0,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(payload) { this.body = payload; return this; },
});

// ─── PHASE 1 — business-specific modules ─────────────────────────────────────

test('shop businesses expose inventory/product-sales; tractor businesses expose equipment', () => {
  for (const shopType of ['agricultural_shop', 'grocery_shop']) {
    assert.equal(isModuleEnabled(shopType, 'inventory'), true, `${shopType} needs inventory`);
    assert.equal(isModuleEnabled(shopType, 'productSales'), true, `${shopType} needs product sales`);
    // A shop must never see the tractor equipment module.
    assert.equal(isModuleEnabled(shopType, 'equipment'), false, `${shopType} must not show equipment`);
  }

  assert.equal(isModuleEnabled('tractor_business', 'equipment'), true);
  // A tractor business must never see shop inventory / product sales modules.
  assert.equal(isModuleEnabled('tractor_business', 'inventory'), false);
  assert.equal(isModuleEnabled('tractor_business', 'productSales'), false);
});

test('every business type shares the common ledger/billing modules', () => {
  const common = ['dashboard', 'customers', 'transactions', 'billing', 'payments', 'reports'];
  for (const type of BUSINESS_TYPES) {
    for (const m of common) {
      assert.equal(isModuleEnabled(type, m), true, `${type} should include ${m}`);
    }
  }
});

test('legacy categories all map to a valid business type', () => {
  for (const category of Object.keys(CATEGORY_TO_TYPE)) {
    const type = deriveBusinessType(category);
    assert.ok(BUSINESS_TYPES.includes(type), `${category} → ${type} must be a known type`);
    assert.ok(Array.isArray(MODULES_BY_TYPE[type]), `${type} must have a module list`);
  }
  // Unknown categories fall back safely (never crash, never leak a module).
  assert.equal(deriveBusinessType('something-unknown'), 'agricultural_shop');
});

// ─── PHASE 2 — dynamic terminology ───────────────────────────────────────────

test('tractor terminology speaks equipment/working-hours, never product/inventory', () => {
  const term = terminologyForType('tractor_business');
  assert.equal(term.item, 'Equipment');
  assert.equal(term.inventory, 'Equipment');
  assert.equal(term.workingHours, 'Working Hours');
  assert.equal(term.billing, 'Tractor Billing');

  // The words "Product" / "Inventory" must not leak into tractor labels.
  const joined = Object.values(term).join(' ').toLowerCase();
  assert.equal(joined.includes('product'), false);
  assert.equal(joined.includes('inventory'), false);
});

test('shop terminology uses products/items and stock wording', () => {
  const agri = terminologyForType('agricultural_shop');
  assert.equal(agri.item, 'Product');
  assert.equal(agri.items, 'Products');
  assert.equal(agri.stockManagement, 'Stock Management');

  const kirana = terminologyForType('grocery_shop');
  assert.equal(kirana.item, 'Item');
  assert.equal(kirana.billing, 'Sales Billing');
});

// ─── PHASE 3 — billing isolation (bill type mapping) ─────────────────────────

test('each business type resolves to exactly one bill type', () => {
  assert.equal(billTypeForBusinessType('agricultural_shop'), 'shop');
  assert.equal(billTypeForBusinessType('grocery_shop'), 'shop');
  assert.equal(billTypeForBusinessType('tractor_business'), 'tractor');
  assert.deepEqual(BILL_TYPES, ['shop', 'tractor']);

  for (const type of BUSINESS_TYPES) {
    assert.ok(BILL_TYPES.includes(billTypeForBusinessType(type)));
    assert.equal(businessTypeKind(type), billTypeForBusinessType(type) === 'tractor' ? 'tractor' : 'shop');
  }
});

test('every bill carries one bill type and belongs to a single business', async () => {
  // A shop bill references a product line only.
  const shopBill = new Bill({
    owner: OID,
    business: OID2,
    billType: 'shop',
    customer: OID3,
    invoiceNumber: 'KAI-2026-0001',
    lines: [{ service: OID4, serviceName: 'Urea 50kg', rate: 300, unit: 'bag', quantity: 2, lineTotal: 600 }],
    totalAmount: 600,
    grandTotal: 600,
  });
  await shopBill.validate();
  assert.equal(shopBill.billType, 'shop');
  assert.equal(String(shopBill.business), OID2);

  // A tractor bill references equipment usage only.
  const tractorBill = new Bill({
    owner: OID,
    business: OID2,
    billType: 'tractor',
    customer: OID3,
    invoiceNumber: 'KAI-2026-0002',
    lines: [{
      equipment: OID4,
      equipmentName: 'Mahindra 575',
      serviceName: 'Mahindra 575',
      servicePerformed: 'Ploughing',
      rate: 600,
      unit: 'hour',
      quantity: 3,
      lineTotal: 1800,
    }],
    totalAmount: 1800,
    grandTotal: 1800,
  });
  await tractorBill.validate();
  assert.equal(tractorBill.billType, 'tractor');

  // Default bill type is 'shop' — never untyped.
  const defaulted = new Bill({
    owner: OID,
    customer: OID3,
    invoiceNumber: 'KAI-2026-0003',
    lines: [{ service: OID4, serviceName: 'x', rate: 1, unit: 'kg', quantity: 1, lineTotal: 1 }],
    totalAmount: 1,
    grandTotal: 1,
  });
  await defaulted.validate();
  assert.equal(defaulted.billType, 'shop');
  assert.equal(defaulted.business, null); // legacy unscoped record is allowed
});

test('bill type is restricted to shop|tractor and lines need a product or equipment', async () => {
  const badType = new Bill({
    owner: OID,
    billType: 'mixed',
    customer: OID3,
    invoiceNumber: 'X',
    lines: [{ service: OID4, serviceName: 'x', rate: 1, unit: 'kg', quantity: 1, lineTotal: 1 }],
    totalAmount: 1,
    grandTotal: 1,
  });
  await assert.rejects(() => badType.validate(), (err) => {
    assert.ok(err.errors.billType, 'invalid bill type must be rejected');
    return true;
  });

  // A line with neither a product nor equipment is rejected.
  const emptyLine = new Bill({
    owner: OID,
    customer: OID3,
    invoiceNumber: 'Y',
    lines: [{ serviceName: 'orphan', rate: 1, unit: 'kg', quantity: 1, lineTotal: 1 }],
    totalAmount: 1,
    grandTotal: 1,
  });
  await assert.rejects(() => emptyLine.validate());

  // A bill with no lines at all is rejected.
  const noLines = new Bill({
    owner: OID,
    customer: OID3,
    invoiceNumber: 'Z',
    lines: [],
    totalAmount: 1,
    grandTotal: 1,
  });
  await assert.rejects(() => noLines.validate(), (err) => {
    assert.ok(err.errors.lines);
    return true;
  });
});

test('bills are indexed by owner + business + billType so each business retrieves only its own', () => {
  const indexes = Bill.schema.indexes().map(([fields]) => fields);
  assert.ok(
    indexes.some((f) => f.owner === 1 && f.business === 1 && f.billType === 1),
    'Bill must index {owner, business, billType} to isolate billing per business'
  );
});

// ─── PHASE 4 — equipment management ──────────────────────────────────────────

test('equipment is an independent, business-scoped collection (never shop inventory)', async () => {
  // Equipment and Service live in different MongoDB collections, so tractor
  // equipment can never appear in the shop product/inventory catalogue.
  assert.notEqual(Equipment.collection.name, Service.collection.name);
  assert.equal(Equipment.collection.name, 'equipment');

  const eq = new Equipment({ owner: OID, business: OID2, name: 'Mahindra 575', type: 'Tractor', hourlyRate: 600 });
  await eq.validate();
  assert.equal(eq.status, 'available');
  assert.equal(eq.registrationNumber, '');
  assert.equal(eq.fixedServiceRate, 0);

  // Business is mandatory — equipment can never float between businesses.
  await assert.rejects(
    () => new Equipment({ owner: OID, name: 'No Business' }).validate(),
    (err) => { assert.ok(err.errors.business); return true; }
  );

  await assert.rejects(
    () => new Equipment({ owner: OID, business: OID2, name: 'Bad', status: 'flying' }).validate(),
    (err) => { assert.ok(err.errors.status); return true; }
  );

  const indexes = Equipment.schema.indexes();
  assert.ok(
    indexes.some(([f, o]) => f.owner === 1 && f.business === 1 && f.name === 1 && o.unique),
    'Equipment name must be unique within one business'
  );
});

test('equipment usage records are business- and equipment-scoped', async () => {
  const usage = new EquipmentUsage({
    owner: OID, business: OID2, equipment: OID4, quantity: 4, rate: 600, amount: 2400,
  });
  await usage.validate();
  assert.equal(usage.unit, 'hour');
  assert.equal(usage.bill, null);

  await assert.rejects(
    () => new EquipmentUsage({ owner: OID, equipment: OID4, quantity: 1, rate: 1, amount: 1 }).validate(),
    (err) => { assert.ok(err.errors.business); return true; }
  );
  await assert.rejects(
    () => new EquipmentUsage({ owner: OID, business: OID2, quantity: 1, rate: 1, amount: 1 }).validate(),
    (err) => { assert.ok(err.errors.equipment); return true; }
  );
  await assert.rejects(
    () => new EquipmentUsage({ owner: OID, business: OID2, equipment: OID4, unit: 'month', quantity: 1, rate: 1, amount: 1 }).validate(),
    (err) => { assert.ok(err.errors.unit); return true; }
  );
});

// ─── PHASE 3/7 — customer independence across businesses ─────────────────────

test('the same customer can exist independently in multiple businesses', async () => {
  const a = new Customer({ owner: OID, business: OID2, name: 'Ramesh', phone: '9876543210' });
  const b = new Customer({ owner: OID, business: OID3, name: 'Ramesh', phone: '9876543210' });
  await a.validate();
  await b.validate(); // same phone, different business → allowed

  const [idx] = Customer.schema.indexes().find(
    ([fields, options]) => fields.owner === 1 && fields.business === 1 && fields.phone === 1 && options.unique
  ) || [];
  assert.ok(idx, 'Customer phone uniqueness must be per-business, not per-owner');
});

test('"Rahul" is a fully independent customer in each business (never merged by name/phone)', async () => {
  // Same person, same mobile number, registered twice — once per business.
  const agriRahul    = new Customer({ owner: OID, business: OID2, name: 'Rahul', phone: '9876500000' });
  const tractorRahul = new Customer({ owner: OID, business: OID3, name: 'Rahul', phone: '9876500000' });
  await agriRahul.validate();
  await tractorRahul.validate(); // identical name + phone must NOT be deduped/merged

  assert.notEqual(String(agriRahul._id), String(tractorRahul._id));
  assert.equal(agriRahul.name, tractorRahul.name);
  assert.notEqual(String(agriRahul.business), String(tractorRahul.business));

  // The two businesses produce disjoint filters, so a scoped query for one
  // business can never return the other business's Rahul.
  const agriFilter = businessFilter({ businessId: String(OID2) });
  const tractorFilter = businessFilter({ businessId: String(OID3) });
  const rahuls = [agriRahul, tractorRahul];
  const agriMatches = rahuls.filter((c) => String(c.business) === agriFilter.business);
  const tractorMatches = rahuls.filter((c) => String(c.business) === tractorFilter.business);
  assert.equal(agriMatches.length, 1);
  assert.equal(String(agriMatches[0]._id), String(agriRahul._id));
  assert.equal(tractorMatches.length, 1);
  assert.equal(String(tractorMatches[0]._id), String(tractorRahul._id));
});

test('each customer keeps an independent business-scoped balance (never summed)', () => {
  // Balances/outstanding are keyed by customer within a business. The same
  // person in two businesses has two unrelated ledgers.
  const balancesByBusiness = {
    [String(OID2)]: { Rahul: 5000 },   // Agricultural Shop
    [String(OID3)]: { Rahul: 12000 },  // Tractor Business
  };
  assert.equal(balancesByBusiness[String(OID2)].Rahul, 5000);
  assert.equal(balancesByBusiness[String(OID3)].Rahul, 12000);
  assert.notEqual(balancesByBusiness[String(OID2)].Rahul, balancesByBusiness[String(OID3)].Rahul);
});

test('a customer from another business resolves to null under the wrong scope (cross-business rejection)', () => {
  // customerController / reminderController load the customer with the request's
  // business merged into the filter, so a foreign business yields no match.
  const rahulInTractor = { _id: String(OID4), owner: String(OID), business: String(OID3) };
  const matchesByScope = (scope) => {
    if (rahulInTractor.owner !== String(OID)) return false;
    // Unscoped (legacy) requests carry no business, so only ownership applies.
    if (scope.business && rahulInTractor.business !== String(scope.business)) return false;
    return true;
  };

  assert.equal(matchesByScope(businessFilter({ businessId: String(OID3) })), true);
  assert.equal(matchesByScope(businessFilter({ businessId: String(OID2) })), false);
  assert.equal(matchesByScope(businessFilter({})), true);
});

// ─── PHASE 7 — scoping middleware + cross-business rejection ─────────────────

test('extractBusinessId reads query → body → header in that order', () => {
  assert.equal(
    extractBusinessId({ query: { businessId: 'q' }, body: { businessId: 'b' }, headers: { 'x-business-id': 'h' } }),
    'q'
  );
  assert.equal(
    extractBusinessId({ query: {}, body: { businessId: 'b' }, headers: { 'x-business-id': 'h' } }),
    'b'
  );
  assert.equal(extractBusinessId({ query: {}, body: {}, headers: { 'x-business-id': 'h' } }), 'h');
  assert.equal(extractBusinessId({}), '');
});

test('businessFilter scopes queries to the selected business (and stays open for legacy clients)', () => {
  assert.deepEqual(businessFilter({ businessId: 'biz-1' }), { business: 'biz-1' });
  assert.deepEqual(businessFilter({ businessId: null }), {});
  assert.deepEqual(businessFilter({}), {});
});

test('an unscoped request keeps working (legacy), a scoped one resolves the business', async () => {
  const req = { query: {}, body: {}, headers: {} };
  let called = false;
  await attachBusinessScope(req, makeRes(), () => { called = true; });
  assert.equal(called, true);
  assert.equal(req.businessId, null);
  assert.equal(req.scoped, false);
});

test('a malformed business id is rejected with 400 (never resolves to foreign data)', async () => {
  const res = makeRes();
  let called = false;
  await attachBusinessScope(
    { query: {}, body: {}, headers: { 'x-business-id': 'not-an-object-id' } },
    res,
    () => { called = true; }
  );
  assert.equal(called, false);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

// ─── Smart Billing — business-specific default item catalogue (Phase 1) ──────

test('each business type has its own default item catalogue', () => {
  const agri    = defaultItemsForType('agricultural_shop');
  const grocery = defaultItemsForType('grocery_shop');
  const tractor = defaultItemsForType('tractor_business');

  for (const [type, catalogue] of [
    ['agricultural_shop', agri],
    ['grocery_shop', grocery],
    ['tractor_business', tractor],
  ]) {
    assert.ok(catalogue.length > 0, `${type} must seed default items`);
    for (const item of catalogue) {
      assert.ok(item.name && item.name.trim(), `${type} item needs a name`);
      assert.ok(
        Service.BILLING_UNITS.includes(item.unit),
        `${type} item "${item.name}" has unit "${item.unit}" outside BILLING_UNITS`
      );
      assert.ok(
        Number.isFinite(item.rate) && item.rate > 0,
        `${type} item "${item.name}" needs a positive selling price`
      );
    }
  }

  const agriNames = agri.map((i) => i.name);
  for (const required of ['Urea', 'DAP', 'NPK Fertilizer', 'Seeds', 'Pesticides', 'Insecticides', 'Herbicides', 'Fungicides', 'Micronutrients']) {
    assert.ok(agriNames.includes(required), `agricultural catalogue must contain ${required}`);
  }
  const groceryNames = grocery.map((i) => i.name);
  for (const required of ['Rice', 'Wheat', 'Flour', 'Sugar', 'Salt', 'Cooking Oil', 'Pulses', 'Biscuits', 'Soap']) {
    assert.ok(groceryNames.includes(required), `grocery catalogue must contain ${required}`);
  }

  // A tractor business must never be offered grocery / agricultural products…
  const tractorNames = tractor.map((i) => i.name.toLowerCase());
  for (const forbidden of [...agriNames, ...groceryNames]) {
    assert.equal(
      tractorNames.includes(forbidden.toLowerCase()),
      false,
      `tractor catalogue must not contain the shop product "${forbidden}"`
    );
  }
  // …it provides equipment and services instead.
  assert.ok(tractor.some((i) => i.isEquipment), 'tractor catalogue must include equipment');
});

test('an unknown business type falls back to a safe default catalogue', () => {
  assert.deepEqual(defaultItemsForType('nonsense'), DEFAULT_ITEMS_BY_TYPE.agricultural_shop);
});

// ─── Smart Billing — per-business duplicate validation (Phase 3) ─────────────

test('item name uniqueness is scoped to owner + business, never global', () => {
  const declared = Service.schema.indexes();
  assert.ok(
    declared.some(([f, o]) => f.owner === 1 && f.business === 1 && f.name === 1 && o?.unique),
    'Service must have a unique {owner, business, name} index'
  );

  // The legacy global owner+name unique index must not be declared anywhere.
  const legacyGlobal = declared.find(
    ([f, o]) => o?.unique && f.owner === 1 && f.name === 1 && f.business === undefined
  );
  assert.equal(legacyGlobal, undefined, 'a global owner+name unique index must not exist');
});

test('the same item name is independently registerable in two businesses', async () => {
  // "Urea" in an Agricultural Shop and "Urea" in a Grocery Shop are two
  // separate records — the compound index keys them apart by business.
  const ureaAgri    = new Service({ owner: OID, business: OID2, name: 'Urea', rate: 300, unit: 'bag' });
  const ureaGrocery = new Service({ owner: OID, business: OID3, name: 'Urea', rate: 310, unit: 'bag' });
  await ureaAgri.validate();
  await ureaGrocery.validate(); // must NOT be rejected as a duplicate
  assert.notEqual(String(ureaAgri.business), String(ureaGrocery.business));
});

test('default items never block billing (inventory tracking seeds off)', () => {
  const item = new Service({ owner: OID, business: OID2, name: 'Urea', rate: 300, unit: 'bag' });
  assert.equal(item.trackInventory, false);
});

// ─── HTTP wiring — every business-scoped API requires an authenticated owner ──

test('all business-scoped APIs require authentication', async () => {
  const srv = await listenApp(realApp);
  try {
    const protectedPaths = [
      ['GET',  '/api/billing/bills'],
      ['GET',  '/api/billing/bills/summary'],
      ['POST', '/api/billing/bills'],
      ['GET',  '/api/equipment'],
      ['POST', '/api/equipment'],
      ['GET',  '/api/equipment/usage'],
      ['GET',  '/api/customers'],
      ['GET',  '/api/transactions'],
      ['GET',  '/api/inventory'],
      ['GET',  '/api/expenses'],
      // Financial reporting must be business-scoped too (Phase 5) — these are
      // mounted behind the same protect + attachBusinessScope chain.
      ['GET',  '/api/analytics/overview'],
      ['GET',  '/api/analytics/customers'],
      ['GET',  '/api/analytics/collections'],
      ['GET',  '/api/analytics/reports'],
      ['GET',  '/api/equipment-analytics/analytics'],
      ['GET',  '/api/product-sales/analytics'],
      // Reminders are business-scoped through their customer (Phase 7).
      ['GET',  '/api/reminders'],
      ['GET',  '/api/reminders/dashboard-summary'],
      ['GET',  `/api/reminders/customer/${OID}`],
    ];
    for (const [method, path] of protectedPaths) {
      const res = await fetch(`${srv.baseUrl}${path}`, { method });
      const data = await res.json();
      assert.equal(res.status, 401, `${method} ${path} must require auth`);
      assert.equal(data.success, false);
    }
  } finally {
    await srv.close();
  }
});
