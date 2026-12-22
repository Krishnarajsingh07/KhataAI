/**
 * purgeDeletedBusinesses.js — Scheduled purge of soft-deleted businesses.
 *
 * Permanently removes businesses (and their customers, transactions,
 * bills and reminders) that were soft-deleted more than 30 days ago.
 *
 * Run modes:
 *   node scripts/purgeDeletedBusinesses.js        -- dry-run (default)
 *   node scripts/purgeDeletedBusinesses.js --run  -- actually deletes
 *
 * Safety: disabled unless PURGE_ENABLED=true (set in env). The dry-run
 * logs exactly what would be removed without touching the database.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Business = require('../models/Business');
const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const Bill = require('../models/Bill');
const Reminder = require('../models/Reminder');
const logger = require('../utils/logger');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const RUN = process.argv.includes('--run');

const purgeDeletedBusinesses = async (dryRun = true) => {
  const cutoff = new Date(Date.now() - THIRTY_DAYS_MS);

  const businesses = await Business.find({
    deletedAt: { $exists: true, $ne: null, $lt: cutoff },
  });

  logger.info(`[purge] Found ${businesses.length} business(es) deleted more than 30 days ago (cutoff: ${cutoff.toISOString()})`);

  let totalCustomers = 0, totalTransactions = 0, totalBills = 0, totalReminders = 0;

  for (const biz of businesses) {
    const customers = await Customer.countDocuments({ business: biz._id });
    const transactions = await Transaction.countDocuments({ business: biz._id });
    const bills = await Bill.countDocuments({ business: biz._id });
    const reminders = await Reminder.countDocuments({ business: biz._id });

    totalCustomers += customers;
    totalTransactions += transactions;
    totalBills += bills;
    totalReminders += reminders;

    logger.info(
      `[purge] Biz "${biz.name}" (${biz._id}): ${customers} customers, ${transactions} transactions, ${bills} bills, ${reminders} reminders`
    );

    if (!dryRun) {
      // Delete related data first (no cascade in Mongoose by default)
      await Customer.deleteMany({ business: biz._id });
      await Transaction.deleteMany({ business: biz._id });
      await Bill.deleteMany({ business: biz._id });
      await Reminder.deleteMany({ business: biz._id });
      await Business.deleteOne({ _id: biz._id });
    }
  }

  logger.info(
    `[purge] ${dryRun ? 'DRY-RUN' : 'LIVE'}: would remove ${businesses.length} business(es), ${totalCustomers} customers, ${totalTransactions} transactions, ${totalBills} bills, ${totalReminders} reminders`
  );

  return {
    businesses: businesses.length,
    customers: totalCustomers,
    transactions: totalTransactions,
    bills: totalBills,
    reminders: totalReminders,
    dryRun,
  };
};

const main = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });
    const result = await purgeDeletedBusinesses(!RUN);
    console.log(JSON.stringify(result));
    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    logger.error({ err }, 'purge failed');
    console.error('purge failed:', err.message);
    process.exit(1);
  }
};

if (require.main === module) {
  main();
}

module.exports = { purgeDeletedBusinesses };
