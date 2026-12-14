const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  // Business this expense belongs to — keeps P&L isolated per business.
  business: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business',
    default: null,
    index: true,
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: false,
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    trim: true,
  },
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
  },
  type: {
    type: String,
    enum: ['expense', 'refund'],
    default: 'expense',
  },
  category: {
    type: String,
    enum: ['utilities', 'rent', 'salary', 'taxes', 'marketing', 'maintenance', 'other'],
    default: 'other',
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'upi', 'bank_transfer', 'card', 'cheque'],
    default: 'cash',
  },
  date: {
    type: Date,
    default: Date.now,
  },
  notes: {
    type: String,
    default: '',
  },
}, { timestamps: true });

// Index for user-based queries
expenseSchema.index({ userId: 1, date: -1 });
expenseSchema.index({ userId: 1, business: 1, date: -1 });

// Index for customer-based queries
expenseSchema.index({ userId: 1, category: 1 });

module.exports = mongoose.model('Expense', expenseSchema);
