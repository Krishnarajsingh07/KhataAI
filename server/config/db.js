const mongoose = require('mongoose');

let reconnectTimer = null;
let listenersAttached = false;

const attachConnectionListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('disconnected', () => {
    if (process.env.NODE_ENV !== 'test' && process.env.MONGODB_URI && !reconnectTimer) {
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (mongoose.connection.readyState === 0) {
          connectDB({ allowRetry: true });
        }
      }, 10000);
      reconnectTimer.unref();
    }
  });

  mongoose.connection.on('connected', () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  });
};

const connectDB = async ({ allowRetry = false } = {}) => {
  if (!process.env.MONGODB_URI) return;
  if (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) return;

  attachConnectionListeners();

  try {
    // Disable command buffering — fail fast when DB is not connected
    mongoose.set('bufferCommands', false);

    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000, // fail fast if Atlas unreachable
      socketTimeoutMS: 45000,
    });
    console.log(`MongoDB connected: ${conn.connection.host}`);

    const Customer = require('../models/Customer');
    if (typeof Customer.ensureIndexesUpToDate === 'function') {
      await Customer.ensureIndexesUpToDate();
    }

    // Drop the stale global `owner_1_name_1` unique index so item names are
    // unique per business, not per owner. Must run before default items are
    // seeded below.
    const Service = require('../models/Service');
    if (typeof Service.ensureIndexesUpToDate === 'function') {
      await Service.ensureIndexesUpToDate();
    }

    // Additive, idempotent business-isolation migrations (backfill businessType,
    // billType and bill-linked transaction business). Safe to run every boot.
    const { runMigrations } = require('./migrations');
    await runMigrations();
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    // Schedule background retry when running as long-lived server so transient
    // network/IP-whitelist issues recover automatically without staying stuck at 503.
    if (allowRetry && !reconnectTimer) {
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connectDB({ allowRetry: true });
      }, 10000);
      reconnectTimer.unref();
    }
  }
};

module.exports = connectDB;
