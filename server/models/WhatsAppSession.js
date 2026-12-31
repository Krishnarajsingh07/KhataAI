'use strict';

const mongoose = require('mongoose');

const whatsappSessionSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true, trim: true, index: true },
    wa_code: { type: String, required: true, unique: true }, // SHA-256 hex hash of the code
    status: { type: String, default: 'pending', enum: ['pending', 'verified', 'expired'] },
    expires_at: { type: Date, required: true },
    created_at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

module.exports = mongoose.model('WhatsAppSession', whatsappSessionSchema);
