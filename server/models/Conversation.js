const mongoose = require('mongoose');

/**
 * Day 9 — AI Assistant conversation thread.
 *
 * Every conversation belongs to exactly one owner (authenticated user) and
 * carries a small amount of follow-up context (last intent / last customer /
 * last range) so questions such as "Aur Mohan ka?" can be resolved.
 */
const conversationSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      trim: true,
      default: 'New conversation',
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
    messageCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    context: {
      lastIntent: { type: String, default: '' },
      lastCustomerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
      lastCustomerName: { type: String, default: '' },
      lastRangeKey: { type: String, default: '' },
      lastLanguage: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

// Fast, owner-scoped "recent conversations" listing.
conversationSchema.index({ owner: 1, lastMessageAt: -1 });

module.exports = mongoose.model('Conversation', conversationSchema);
