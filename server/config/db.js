const mongoose = require('mongoose');

const connectDB = async () => {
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
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    // Don't exit — let checkDB() handle DB-dependent routes gracefully
  }
};

module.exports = connectDB;
