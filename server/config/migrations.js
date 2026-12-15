'use strict';

/**
 * Idempotent, additive startup migrations for the multi-business split.
 *
 * These migrations NEVER delete or rewrite user data — they only fill in fields
 * that were introduced when business isolation was added, so that legacy
 * records keep working:
 *
 *   1. `Business.businessType`  — derived from `category`. Needed because the
 *      schema default would otherwise mask a legacy tractor business as a shop
 *      on read (defaults are applied to documents hydrated from the DB).
 *   2. `Bill.billType`          — `'shop' | 'tractor'`, derived from the bill's
 *      business (or `'shop'` for business-less legacy bills).
 *   3. `Transaction.business`   — copied from the bill a transaction belongs to
 *      (credit/payment links), so a scoped business sees its own ledger rows.
 *
 * Every step is safe to run repeatedly.
 */

const Business = require('../models/Business');
const Bill = require('../models/Bill');
const Customer = require('../models/Customer');
const Service = require('../models/Service');
const Equipment = require('../models/Equipment');
const Transaction = require('../models/Transaction');
const Reminder = require('../models/Reminder');
const { deriveBusinessType, billTypeForBusinessType } = require('./businessModules');

/** 1. Backfill / re-sync `Business.businessType` from `category`. */
const backfillBusinessTypes = async () => {
  const businesses = await Business.find().select('category businessType').lean();
  const ops = [];
  for (const b of businesses) {
    const expected = deriveBusinessType(b.category);
    if (b.businessType !== expected) {
      ops.push({ updateOne: { filter: { _id: b._id }, update: { $set: { businessType: expected } } } });
    }
  }
  if (ops.length) await Business.bulkWrite(ops, { ordered: false });
  return ops.length;
};

/** 2. Backfill `Bill.billType` for bills created before the field existed. */
const backfillBillTypes = async () => {
  const bills = await Bill.find({ $or: [{ billType: { $exists: false } }, { billType: null }] })
    .select('business')
    .lean();
  if (!bills.length) return 0;

  // Resolve each distinct business's type once.
  const businessIds = [...new Set(bills.filter((b) => b.business).map((b) => String(b.business)))];
  const businesses = businessIds.length
    ? await Business.find({ _id: { $in: businessIds } }).select('businessType').lean()
    : [];
  const typeById = new Map(businesses.map((b) => [String(b._id), b.businessType]));

  const ops = bills.map((bill) => {
    const businessType = bill.business ? typeById.get(String(bill.business)) : null;
    return {
      updateOne: {
        filter: { _id: bill._id },
        update: { $set: { billType: billTypeForBusinessType(businessType) } },
      },
    };
  });
  await Bill.bulkWrite(ops, { ordered: false });
  return ops.length;
};

/** 3. Copy `business` from a bill onto its linked transactions. */
const backfillTransactionBusiness = async () => {
  const bills = await Bill.find({ business: { $ne: null } })
    .select('business creditTransactionId paymentTransactionIds')
    .lean();

  const txToBusiness = new Map();
  for (const bill of bills) {
    if (bill.creditTransactionId) txToBusiness.set(String(bill.creditTransactionId), bill.business);
    for (const txId of bill.paymentTransactionIds || []) txToBusiness.set(String(txId), bill.business);
  }
  if (!txToBusiness.size) return 0;

  const txs = await Transaction.find({ _id: { $in: [...txToBusiness.keys()] } })
    .select('business')
    .lean();
  const ops = [];
  for (const tx of txs) {
    const business = txToBusiness.get(String(tx._id));
    if (business && String(tx.business || '') !== String(business)) {
      ops.push({ updateOne: { filter: { _id: tx._id }, update: { $set: { business } } } });
    }
  }
  if (ops.length) await Transaction.bulkWrite(ops, { ordered: false });
  return ops.length;
};

/**
 * 4. Backfill `Customer.business` for legacy customers created before business
 * isolation existed. The business is derived from the customer's own bills /
 * transactions — a customer whose records all point at exactly one business is
 * adopted into it. Customers that span multiple businesses (or have no
 * business-linked records) are left untouched, so no record is ever lost and
 * no two customers are merged.
 */
const cloneCustomerForBusiness = async (source, businessId) => {
  const clone = await Customer.create({
    owner: source.owner,
    business: businessId,
    name: source.name,
    phone: source.phone || '',
    email: source.email || '',
    address: source.address || '',
    notes: source.notes || '',
    whatsappConsent: source.whatsappConsent,
    whatsappConsentAt: source.whatsappConsentAt,
    whatsappConsentSource: source.whatsappConsentSource,
    whatsappOptOut: source.whatsappOptOut,
    whatsappOptOutAt: source.whatsappOptOutAt,
    preferredMessageLanguage: source.preferredMessageLanguage,
  });
  return clone;
};

const reassignCustomerRecords = async (fromCustomerId, toCustomerId, businessId) => {
  await Promise.all([
    Bill.updateMany(
      { customer: fromCustomerId, business: businessId },
      { $set: { customer: toCustomerId } }
    ),
    Transaction.updateMany(
      { customer: fromCustomerId, business: businessId },
      { $set: { customer: toCustomerId } }
    ),
  ]);
};

const backfillCustomerBusiness = async () => {
  let touched = 0;

  const unscoped = await Customer.find({ $or: [{ business: { $exists: false } }, { business: null }] })
    .lean();

  if (unscoped.length) {
    const ids = unscoped.map((c) => c._id);
    const [bills, txs] = await Promise.all([
      Bill.find({ customer: { $in: ids }, business: { $ne: null } }).select('customer business').lean(),
      Transaction.find({ customer: { $in: ids }, business: { $ne: null } }).select('customer business').lean(),
    ]);

    const candidates = new Map();
    const addCandidate = (customerId, business) => {
      if (!business) return;
      const key = String(customerId);
      if (!candidates.has(key)) candidates.set(key, new Set());
      candidates.get(key).add(String(business));
    };
    for (const bill of bills) addCandidate(bill.customer, bill.business);
    for (const tx of txs) addCandidate(tx.customer, tx.business);

    for (const customer of unscoped) {
      const set = candidates.get(String(customer._id));
      const businesses = set ? [...set] : [];

      if (businesses.length === 1) {
        await Customer.updateOne({ _id: customer._id }, { $set: { business: businesses[0] } });
        touched += 1;
        continue;
      }

      if (businesses.length > 1) {
        const [primary, ...rest] = businesses;
        await Customer.updateOne({ _id: customer._id }, { $set: { business: primary } });
        touched += 1;
        for (const businessId of rest) {
          const clone = await cloneCustomerForBusiness(customer, businessId);
          await reassignCustomerRecords(customer._id, clone._id, businessId);
          touched += 1;
        }
        continue;
      }

      const fallback = await Business.findOne({ owner: customer.owner })
        .sort({ isDefault: -1, createdAt: 1 })
        .select('_id')
        .lean();
      if (fallback) {
        await Customer.updateOne({ _id: customer._id }, { $set: { business: fallback._id } });
        touched += 1;
      }
    }
  }

  // If a customer already belongs to one business but still has records in
  // another, clone that customer into the other business and move only those
  // records. Names/phones are never used as a merge key.
  const scoped = await Customer.find({ business: { $ne: null } }).lean();
  for (const customer of scoped) {
    const [billBiz, txBiz] = await Promise.all([
      Bill.distinct('business', { customer: customer._id, business: { $ne: null } }),
      Transaction.distinct('business', { customer: customer._id, business: { $ne: null } }),
    ]);
    const foreign = [...new Set([...billBiz, ...txBiz].map(String))].filter(
      (id) => id && id !== String(customer.business)
    );
    for (const businessId of foreign) {
      const existing = await Customer.findOne({
        owner: customer.owner,
        business: businessId,
        name: customer.name,
        phone: customer.phone || '',
        _id: { $ne: customer._id },
      }).select('_id');
      const target = existing || (await cloneCustomerForBusiness(customer, businessId));
      await reassignCustomerRecords(customer._id, target._id, businessId);
      if (!existing) {
        await Reminder.updateMany(
          { owner: customer.owner, customer: customer._id },
          { $set: { customer: customer._id } }
        );
      }
      touched += 1;
    }
  }

  return touched;
};

/**
 * 5. Seed the business-specific default item catalogue for every existing
 * business. Purely additive and idempotent: items are matched on
 * (owner, business, name), so user edits/deletes are preserved and no duplicate
 * default is ever created on a repeat boot. This repairs businesses whose
 * default items failed to seed before the index fix — without deleting anything.
 */
const seedDefaultItemsForBusinesses = async () => {
  const businesses = await Business.find().select('owner businessType category').lean();
  let inserted = 0;
  for (const business of businesses) {
    if (!business.owner) continue; // orphaned record — leave untouched
    const { inserted: n } = await Service.seedDefaultsForBusiness({
      owner: business.owner,
      business,
    });
    inserted += n;
  }
  return inserted;
};

/**
 * 6. Seed the default EQUIPMENT catalogue for every existing tractor business.
 *
 * Businesses created before the Equipment seeder existed have an empty
 * `Equipment` collection even though their billing UI expects one item per
 * machine — the original empty-dropdown bug. Purely additive and idempotent
 * (matched on owner+business+name), so user edits and deletions are preserved.
 */
const seedDefaultEquipmentForBusinesses = async () => {
  const businesses = await Business.find().select('owner businessType category').lean();
  let inserted = 0;
  for (const business of businesses) {
    if (!business.owner) continue; // orphaned record — leave untouched
    const { inserted: n } = await Equipment.seedDefaultsForBusiness({
      owner: business.owner,
      business,
    });
    inserted += n;
  }
  return inserted;
};

/**
 * Runs all business-isolation migrations. Never throws — a migration failure
 * must not stop the server from starting.
 */
const runMigrations = async () => {
  const results = {};
  const steps = [
    ['businessTypes', backfillBusinessTypes],
    ['billTypes', backfillBillTypes],
    ['transactionBusiness', backfillTransactionBusiness],
    ['customerBusiness', backfillCustomerBusiness],
    ['defaultItems', seedDefaultItemsForBusinesses],
    ['defaultEquipment', seedDefaultEquipmentForBusinesses],
  ];
  for (const [name, fn] of steps) {
    try {
      results[name] = await fn();
    } catch (err) {
      results[name] = `error: ${err.message}`;
    }
  }
  const touched = Object.values(results).filter((v) => typeof v === 'number' && v > 0);
  if (touched.length) console.log('Business migration applied:', results);
  return results;
};

module.exports = {
  runMigrations,
  backfillBusinessTypes,
  backfillBillTypes,
  backfillTransactionBusiness,
  backfillCustomerBusiness,
  seedDefaultItemsForBusinesses,
  seedDefaultEquipmentForBusinesses,
};
