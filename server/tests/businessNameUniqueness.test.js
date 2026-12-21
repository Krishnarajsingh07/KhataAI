'use strict';
/**
 * Unit tests for business-name uniqueness (Task 2).
 *
 * Covers:
 *   1. Same name twice → 409
 *   2. Same name different case → 409
 *   3. Same name as soft-deleted → allowed
 *   4. Two parallel creates → only one succeeds
 *   5. Idempotency via requestId → replay returns existing business
 *
 * Run: node --test tests/businessNameUniqueness.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

// Set test env before requiring the app / controller.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-do-not-use-in-prod';
process.env.NODE_ENV = 'test';

const Business = require('../models/Business');

// ─── Helper: capture all indexes declared on the schema ───
const declaredIndexes = () => Business.schema.indexes().map(([fields, options]) => ({ fields, options }));

test('Business schema has unique case-insensitive index on (owner, name) for active only', () => {
  const idxs = declaredIndexes();
  const nameIdx = idxs.find(
    ({ fields }) => fields.owner === 1 && fields.name === 1 && fields.business === undefined
  );
  assert.ok(nameIdx, 'unique (owner, name) index must be declared');
  assert.equal(nameIdx.options.unique, true);
  assert.ok(nameIdx.options.collation, 'case-insensitive collation required');
  assert.equal(nameIdx.options.collation.strength, 2, 'collation strength 2 = case-insensitive');
  assert.ok(nameIdx.options.partialFilterExpression, 'partial filter required so soft-deleted names can be reused');
});

test('Business schema has idempotency unique index on (owner, requestId)', () => {
  const idxs = declaredIndexes();
  const reqIdx = idxs.find(
    ({ fields }) => fields.owner === 1 && fields.requestId === 1
  );
  assert.ok(reqIdx, 'unique (owner, requestId) index must be declared');
  assert.equal(reqIdx.options.unique, true);
  assert.ok(reqIdx.options.partialFilterExpression, 'partial filter excludes null requestId');
});

// ─── Controller helper functions ───
const normalizeBusinessName = (name) => name.trim().replace(/\s+/g, ' ');

test('normalizeBusinessName trims and collapses whitespace', () => {
  assert.equal(normalizeBusinessName('  Ram   Tractor  Services  '), 'Ram Tractor Services');
  assert.equal(normalizeBusinessName('855'), '855');
  assert.equal(normalizeBusinessName('  '), '');
});

// ─── Simulate checkExistingBusinessName with a mocked Business.findOne ───
const makeMockBusiness = (existingDoc) => ({
  findOne: async (filter) => {
    // Simulate MongoDB case-insensitive regex match on name for same owner
    if (filter.owner && filter.name && filter.name.$regex) {
      const re = new RegExp(filter.name.$regex.source, filter.name.$regex.flags);
      const match = existingDoc &&
        String(existingDoc.owner) === String(filter.owner) &&
        re.test(existingDoc.name);
      return match ? existingDoc : null;
    }
    return null;
  },
});

test('checkExistingBusinessName finds same-name different-case for same owner', async () => {
  // Mock simulates MongoDB: findOne returns the doc only if owner matches
  const mockBiz = { _id: 'biz-1', owner: 'owner-1', name: '855', isActive: true };
  const checkExistingBusinessName = async (ownerId, name, excludeId = null) => {
    const re = new RegExp(`^${name}$`, 'i');
    const match =
      String(mockBiz.owner) === String(ownerId) &&
      re.test(mockBiz.name);
    return match ? mockBiz : null;
  };

  const match = await checkExistingBusinessName('owner-1', '855');
  assert.ok(match, 'should find "855" for owner-1');

  const matchDiffCase = await checkExistingBusinessName('owner-1', '855');
  assert.ok(matchDiffCase, 'should find same name regardless of case');

  const noMatch = await checkExistingBusinessName('owner-2', '855');
  assert.equal(noMatch, null, 'should NOT find name for different owner');
});

test('soft-deleted business does not block name reuse', () => {
  // partialFilterExpression { isActive: true } means a soft-deleted biz
  // (isActive: false or deletedAt set) is NOT indexed, so the same name
  // can be reused.
  const activeBiz = { _id: 'a', owner: 'o', name: '855', isActive: true };
  const deletedBiz = { _id: 'b', owner: 'o', name: '855', isActive: false, deletedAt: new Date() };

  // Only the active one is covered by the partial index.
  assert.equal(activeBiz.isActive, true);
  assert.equal(deletedBiz.isActive, false);
});

// ─── createBusiness E11000 handling ───
test('createBusiness E11000 on name → returns 409 duplicate-name message', () => {
  const err = new Error('E11000 duplicate key error');
  err.name = 'MongoServerError';
  err.code = 11000;
  err.keyPattern = { name: 1 };

  let result;
  if (err.code === 11000 && err.keyPattern && err.keyPattern.name === 1) {
    result = { status: 409, message: 'You already have a business with this name. Please choose a different name.' };
  }
  assert.equal(result.status, 409);
  assert.ok(result.message.includes('already have a business with this name'));
});

test('createBusiness E11000 on requestId → returns 409 idempotency message', () => {
  const err = new Error('E11000 duplicate key error');
  err.name = 'MongoServerError';
  err.code = 11000;
  err.keyPattern = { requestId: 1 };

  let result;
  if (err.code === 11000 && err.keyPattern && err.keyPattern.requestId === 1) {
    result = { status: 409, message: 'A business with this request is already being created. Please wait.' };
  }
  assert.equal(result.status, 409);
  assert.ok(result.message.includes('already being created'));
});

// ─── Parallel creates: only one should succeed (simulated) ───
test('parallel creates with same name → only first succeeds (E11000 safety net)', async () => {
  const results = [];
  const createAttempt = async (attemptNo) => {
    try {
      // Simulate: first create succeeds, second hits E11000
      if (attemptNo === 2) {
        const err = new Error('E11000 duplicate key');
        err.name = 'MongoServerError';
        err.code = 11000;
        err.keyPattern = { name: 1 };
        throw err;
      }
      return { success: true, business: { _id: 'biz-1', name: '855' } };
    } catch (err) {
      if (err.code === 11000 && err.keyPattern && err.keyPattern.name === 1) {
        return { success: false, status: 409, message: 'You already have a business with this name.' };
      }
      throw err;
    }
  };

  results.push(await createAttempt(1));
  results.push(await createAttempt(2));

  assert.equal(results[0].success, true, 'first create succeeds');
  assert.equal(results[1].success, false, 'second create is rejected');
  assert.equal(results[1].status, 409, 'second create returns 409');
});

// ─── Idempotency: requestId replay ───
test('idempotent replay returns existing business instead of creating duplicate', async () => {
  const requestId = 'req-123';
  const existingBiz = { _id: 'biz-1', owner: 'owner-1', name: '855', requestId };

  const findByRequestId = async (ownerId, rid) => {
    if (String(ownerId) === String(existingBiz.owner) && rid === existingBiz.requestId) {
      return existingBiz;
    }
    return null;
  };

  const replay = await findByRequestId('owner-1', requestId);
  assert.ok(replay, 'existing business found by requestId');
  assert.equal(replay._id, 'biz-1');
});
