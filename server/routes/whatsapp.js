const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const whatsappService = require('../services/whatsappService');
const Customer = require('../models/Customer');
const User = require('../models/User');
const protect = require('../middleware/protect');
const {
  checkSendPermission,
  dispatchReminder,
  generateReminderMessage,
} = require('../services/reminderMessagingService');

router.use(protect);

// ─── Meta webhook (verification + inbound events) ──────────────────────────
router.get('/webhook', whatsappService.verifyWebhook);
router.post('/webhook', whatsappService.handleIncomingWebhook);

// ─── Connection status ─────────────────────────────────────────────────────
// Credentials live in the server environment (never in the browser). This
// reports the *real* state — it never claims a connection that is not there.
router.get('/status', (req, res) => {
  const configured = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN &&
      process.env.WHATSAPP_PHONE_NUMBER_ID &&
      process.env.WHATSAPP_BUSINESS_ACCOUNT_ID
  );
  return res.json({
    success: true,
    configured,
    status: configured ? 'connected' : 'disconnected',
    provider: 'meta_cloud_api',
    phoneNumberId: configured ? process.env.WHATSAPP_PHONE_NUMBER_ID : null,
    businessAccountId: configured ? process.env.WHATSAPP_BUSINESS_ACCOUNT_ID : null,
    message: configured
      ? 'WhatsApp Business (Meta Cloud API) is configured.'
      : 'WhatsApp Business is not configured. Set WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_BUSINESS_ACCOUNT_ID in the server environment.',
  });
});

// WhatsApp credentials are provisioned through environment variables, so a
// self-serve runtime connect/disconnect is not available. Respond honestly
// instead of simulating a successful connection.
router.post('/connect', (req, res) => {
  const configured = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );
  return res.status(configured ? 200 : 501).json({
    success: configured,
    configured,
    status: configured ? 'connected' : 'disconnected',
    message: configured
      ? 'WhatsApp Business is already configured via server environment variables.'
      : 'Runtime WhatsApp connection is not supported. Configure WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in the server environment, then restart the server.',
    hint: 'Credentials are read from the server .env (WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_BUSINESS_ACCOUNT_ID, WHATSAPP_VERIFY_TOKEN).',
  });
});

router.post('/disconnect', (req, res) => {
  return res.status(501).json({
    success: false,
    configured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN),
    message:
      'Runtime WhatsApp disconnection is not supported. Remove the WHATSAPP_* variables from the server environment and restart the server.',
    hint: 'No credentials were changed and no messages were affected.',
  });
});

// ─── Low-level send helpers (real provider, honest errors) ─────────────────
router.post('/send-text', async (req, res) => {
  const { to, text } = req.body || {};
  const recipient = String(to || '').replace(/\D/g, '');
  if (recipient.length < 10 || !text || !String(text).trim()) {
    return res.status(400).json({ success: false, message: 'A valid recipient and message are required.' });
  }
  try {
    const result = await whatsappService.sendTextMessage(recipient, String(text).trim());
    if (result.success) return res.json({ success: true, messageId: result.messageId });
    return res.status(502).json({ success: false, error: result.error });
  } catch (error) {
    // whatsappService throws when the Meta Cloud API is not configured.
    return res.status(503).json({ success: false, message: error.message });
  }
});

router.post('/send-template', async (req, res) => {
  const { to, templateName, context } = req.body || {};
  const recipient = String(to || '').replace(/\D/g, '');
  if (recipient.length < 10 || !templateName) {
    return res.status(400).json({ success: false, message: 'A valid recipient and template name are required.' });
  }
  try {
    const result = await whatsappService.sendTemplateMessage(recipient, templateName, context || {});
    if (result.success) return res.json({ success: true, messageId: result.messageId });
    return res.status(502).json({ success: false, error: result.error });
  } catch (error) {
    return res.status(503).json({ success: false, message: error.message });
  }
});

router.get('/status/:messageId', async (req, res) => {
  try {
    const result = await whatsappService.getMessageStatus(req.params.messageId);
    return res.status(result.success ? 200 : 502).json(result);
  } catch (error) {
    return res.status(503).json({ success: false, message: error.message });
  }
});

// ─── Consent-gated reminder send (reuses the Phase 5 messaging service) ────
router.post('/send-reminder', async (req, res) => {
  try {
    const { customerId, message } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({ success: false, message: 'Invalid customer ID.' });
    }

    const customer = await Customer.findById(customerId).select(
      'name phone owner preferredMessageLanguage whatsappConsent whatsappOptOut'
    );
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found.' });
    }
    if (customer.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const owner = await User.findById(req.user._id).select('name language business notifications');
    const businessName = owner?.business?.businessName || owner?.name || '';

    const text =
      typeof message === 'string' && message.trim()
        ? message.trim()
        : generateReminderMessage({
            customerName: customer.name,
            businessName,
            language: customer.preferredMessageLanguage || owner?.language || 'en',
            fallbackLanguage: owner?.language || 'en',
          }).message;

    const permission = checkSendPermission({ owner, customer, channel: 'whatsapp' });
    if (!permission.allowed) {
      return res.status(403).json({ success: false, message: permission.reason, permission });
    }

    const delivery = await dispatchReminder({ owner, customer, channel: 'whatsapp', message: text });
    return res.status(delivery.delivered ? 200 : 502).json({
      success: delivery.delivered,
      message: delivery.delivered ? 'WhatsApp reminder sent.' : `Not sent: ${delivery.reason}`,
      delivery,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ─── Customer WhatsApp consent (owner-scoped, read-only) ───────────────────
router.get('/consent/:customerId', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.customerId)) {
      return res.status(400).json({ success: false, message: 'Invalid customer ID.' });
    }
    const customer = await Customer.findById(req.params.customerId).select(
      'name phone owner whatsappConsent whatsappOptOut'
    );
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found.' });
    }
    if (customer.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const hasPhone = /^[6-9]\d{9}$/.test(String(customer.phone || ''));
    return res.json({
      success: true,
      customerId: customer._id,
      name: customer.name,
      consent: Boolean(customer.whatsappConsent),
      optOut: Boolean(customer.whatsappOptOut),
      canMessage: Boolean(customer.whatsappConsent) && !customer.whatsappOptOut && hasPhone,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
