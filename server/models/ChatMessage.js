const mongoose = require('mongoose');

/**
 * Day 9 — a single chat message inside an assistant conversation.
 *
 * Both `owner` and `conversation` are stored so every read can be scoped to
 * the authenticated user (defence in depth against cross-user access).
 * Assistant messages keep a snapshot of the verified figures that were shown
 * (`data`) plus the detection metadata so history can be re-rendered faithfully.
 */
const chatMessageSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: [4000, 'Message cannot exceed 4000 characters'],
    },
    intent: { type: String, default: '' },
    language: { type: String, default: '' },
    // Identifies how the reply was produced. For Day 9 this is always
    // 'rules-engine' (no external model is connected by default).
    source: { type: String, default: '' },
    // { cards, customers, meta } snapshot for rendering summary cards / links.
    data: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

// Chronological replay per conversation, always owner-scoped.
chatMessageSchema.index({ owner: 1, conversation: 1, createdAt: 1 });

module.exports = mongoose.model('ChatMessage', chatMessageSchema);
