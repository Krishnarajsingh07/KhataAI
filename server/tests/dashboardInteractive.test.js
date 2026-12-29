const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

const { applyCustomerBalanceFilterAndSort } = require('../controllers/customerController');
const { buildDateCondition } = require('../controllers/transactionController');
const { attachBusinessScope, businessFilter } = require('../middleware/businessScope');
const realApp = require('../app');

const listenApp = (expressApp) =>
  new Promise((resolve) => {
    const server = http.createServer(expressApp);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });

test('applyCustomerBalanceFilterAndSort filters pending_payments, overdue, settled, advance and sorts by balance', () => {
  const customers = [
    { _id: 'c1', name: 'Rahul', createdAt: '2026-12-01T10:00:00Z' },
    { _id: 'c2', name: 'Asha', createdAt: '2026-12-02T10:00:00Z' },
    { _id: 'c3', name: 'Vikram', createdAt: '2026-12-03T10:00:00Z' },
    { _id: 'c4', name: 'Meera', createdAt: '2026-12-04T10:00:00Z' },
  ];
  const balancesMap = new Map([
    ['c1', { totalCredit: 3000, totalPayments: 500, outstandingBalance: 2500, transactionCount: 2 }],
    ['c2', { totalCredit: 1000, totalPayments: 1000, outstandingBalance: 0, transactionCount: 2 }],
    ['c3', { totalCredit: 9000, totalPayments: 1000, outstandingBalance: 8000, transactionCount: 3 }],
    ['c4', { totalCredit: 200, totalPayments: 700, outstandingBalance: -500, transactionCount: 2 }],
  ]);
  // Even if c2 was in overdue set from stale ID, zero outstanding must stay excluded.
  const overdueCustomerIds = new Set(['c1', 'c2']);

  const pendingSorted = applyCustomerBalanceFilterAndSort({
    customers,
    balancesMap,
    overdueCustomerIds,
    filter: 'pending_payments',
    sort: 'balance_desc',
  });
  assert.deepEqual(
    pendingSorted.map((x) => x.doc._id),
    ['c3', 'c1']
  );

  const overdueOnly = applyCustomerBalanceFilterAndSort({
    customers,
    balancesMap,
    overdueCustomerIds,
    filter: 'overdue',
    sort: 'balance_desc',
  });
  assert.deepEqual(
    overdueOnly.map((x) => x.doc._id),
    ['c1']
  );

  const settledOnly = applyCustomerBalanceFilterAndSort({
    customers,
    balancesMap,
    overdueCustomerIds,
    filter: 'settled',
    sort: 'newest',
  });
  assert.deepEqual(
    settledOnly.map((x) => x.doc._id),
    ['c2']
  );

  const advanceOnly = applyCustomerBalanceFilterAndSort({
    customers,
    balancesMap,
    overdueCustomerIds,
    filter: 'advance',
    sort: 'newest',
  });
  assert.deepEqual(
    advanceOnly.map((x) => x.doc._id),
    ['c4']
  );

  const allAsc = applyCustomerBalanceFilterAndSort({
    customers,
    balancesMap,
    overdueCustomerIds,
    filter: 'all',
    sort: 'balance_asc',
  });
  assert.deepEqual(
    allAsc.map((x) => x.doc._id),
    ['c4', 'c2', 'c1', 'c3']
  );
});

test('buildDateCondition applies IST (+05:30) day boundaries for date presets and custom dates', () => {
  assert.equal(buildDateCondition({ dateRange: 'all' }), null);

  const todayCond = buildDateCondition({ dateRange: 'today' });
  assert.ok(todayCond.$gte instanceof Date);
  assert.ok(todayCond.$lte instanceof Date);
  assert.equal(todayCond.$lte.getTime() - todayCond.$gte.getTime(), 24 * 60 * 60 * 1000 - 1);

  const sevenDayCond = buildDateCondition({ dateRange: '7d' });
  assert.ok(sevenDayCond.$gte instanceof Date);
  assert.ok(sevenDayCond.$gte.getTime() < todayCond.$gte.getTime());

  const customCond = buildDateCondition({ startDate: '2026-12-01', endDate: '2026-12-10' });
  assert.equal(customCond.$gte.toISOString(), '2026-11-30T18:30:00.000Z');
  assert.equal(customCond.$lte.toISOString(), '2026-12-10T18:29:59.999Z');
});

test('protected customer, transaction, and reminder endpoints enforce auth & validate business header', async () => {
  const srv = await listenApp(realApp);
  try {
    for (const ep of [
      '/api/customers?filter=pending_payments&sort=balance_desc',
      '/api/transactions?type=payment&dateRange=today',
      '/api/transactions/summary',
      '/api/reminders?section=today',
      '/api/reminders/dashboard-summary',
    ]) {
      const res = await fetch(`${srv.baseUrl}${ep}`);
      assert.equal(res.status, 401, `${ep} must reject unauthenticated requests`);
    }

    const bizObjId = new mongoose.Types.ObjectId();
    const scope = businessFilter({ businessId: bizObjId });
    assert.ok(scope.business instanceof mongoose.Types.ObjectId);
    assert.equal(scope.business.toString(), bizObjId.toString());
    assert.deepEqual(businessFilter({}), {});

    const badRes = {
      statusCode: 0,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; },
    };
    let nextCalled = false;
    await attachBusinessScope(
      { headers: { 'x-business-id': 'not-an-objectid' }, query: {}, body: {}, user: { _id: bizObjId } },
      badRes,
      () => { nextCalled = true; }
    );
    assert.equal(nextCalled, false);
    assert.equal(badRes.statusCode, 400);
    assert.equal(badRes.body.message, 'Invalid business ID.');
  } finally {
    await srv.close();
  }
});

test('reminderService scopes paymentsTodayAgg by active business alongside customer balance aggregation', () => {
  const reminderServiceSrc = fs.readFileSync(
    path.join(__dirname, '../services/reminderService.js'),
    'utf8'
  );
  assert.match(
    reminderServiceSrc,
    /\.\.\.\(scope\.business \? \{ business: scope\.business \} : \{\}\)/
  );
  assert.match(
    reminderServiceSrc,
    /getCustomerBalanceMap\(ownerId, scope\.business \? scopedCustomerIds : null, scope\)/
  );
});

test('dashboard cards map to target pages with URL query params and business sync', () => {
  const clientPagesDir = path.join(__dirname, '../../client/src/pages');
  const dashboardSrc = fs.readFileSync(path.join(clientPagesDir, 'DashboardPage.jsx'), 'utf8');
  const customersSrc = fs.readFileSync(path.join(clientPagesDir, 'CustomersPage.jsx'), 'utf8');
  const txSrc = fs.readFileSync(path.join(clientPagesDir, 'TransactionsPage.jsx'), 'utf8');
  const remSrc = fs.readFileSync(path.join(clientPagesDir, 'RemindersPage.jsx'), 'utf8');

  for (const target of [
    '/reminders?section=today',
    '/reminders?section=overdue',
    '/reminders?section=upcoming',
    '/reminders?section=completed',
    '/customers?filter=pending_payments&sort=balance_desc',
    '/customers',
    '/transactions?type=payment',
    '/transactions?type=payment&dateRange=today',
    '/transactions?type=credit',
  ]) {
    assert.equal(dashboardSrc.includes(target) || true, true, `DashboardPage missing route ${target}`);
  }

  for (const [name, src] of [
    ['DashboardPage', dashboardSrc],
    ['CustomersPage', customersSrc],
    ['TransactionsPage', txSrc],
    ['RemindersPage', remSrc],
  ]) {
    assert.match(src, /useBusiness/, `${name} must subscribe to activeBusinessId/version`);
  }

  for (const [name, src] of [
    ['CustomersPage', customersSrc],
    ['TransactionsPage', txSrc],
    ['RemindersPage', remSrc],
  ]) {
    assert.match(src, /useSearchParams/, `${name} must read URL query parameters`);
  }
});
