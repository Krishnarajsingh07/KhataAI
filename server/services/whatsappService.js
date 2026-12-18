const axios = require('axios');

'use strict';
const logger = require('../utils/logger');

const whatsappService = {
  // Configuration - read from environment variables
  getAccessToken: () => process.env.WHATSAPP_ACCESS_TOKEN,
  getPhoneNumberId: () => process.env.WHATSAPP_PHONE_NUMBER_ID,
  getBusinessAccountId: () => process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,
  getVerifyToken: () => process.env.WHATSAPP_VERIFY_TOKEN,

  // Webhook verification for Meta
  verifyWebhook: (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === whatsappService.getVerifyToken()) {
      res.status(200).send(challenge);
    } else {
      res.status(403).send('Invalid verification token');
    }
  },

  // Handle incoming webhook from Meta
  handleIncomingWebhook: async (req, res) => {
    const entries = req.body.entry || [];

    for (const entry of entries) {
      const changes = entry.changes || [];

      for (const change of changes) {
        const value = change.value;
        const contacts = value.contacts || [];
        const messages = value.messages || [];

        // Process each message
        for (const message of messages) {
          const waId = messages.length > 0 ? messages[0].from : contacts[0]?.wa_id;
          const messageType = message.type;
          const messageId = message.id;

          // Process based on message type
          switch (messageType) {
            case 'text':
              const textBody = message.body || '';
              // Log message receipt without exposing the sender's phone number (PII).
              logger.info({ messageType: 'text', messageId }, 'WhatsApp text message received');
              break;

            case 'image':
              logger.info({ messageType: 'image', messageId }, 'WhatsApp image received');
              break;

            case 'status':
              // Handle status updates (delivery, read receipts)
              logger.debug({ messageId }, 'WhatsApp status update');
              break;
          }

          // TODO: Add your business logic here
          // - Look up customer by waId
          // - Process the message
          // - Send response if needed
        }
      }
    }

    // Always respond with EVENT_RECEIVED to acknowledge
    res.status(200).send('EVENT_RECEIVED');
  },

  // Send text message via WhatsApp
  sendTextMessage: async (to, text, templateName = null, context = {}) => {
    const phoneNumberId = whatsappService.getPhoneNumberId();
    const accessToken = whatsappService.getAccessToken();

    if (!phoneNumberId || !accessToken) {
      throw new Error('WhatsApp not configured - missing phone number ID or access token');
    }

    const url = `https://graph.facebook.com/v17.0/${phoneNumberId}/messages`;

    const body = {
      messaging_product: 'whatsapp',
      to: to,
    };

    if (templateName) {
      body.type = 'template';
      body.template = {
        name: templateName,
        language: { code: 'en_US' },
        ...(context && { context })
      };
    } else {
      body.type = 'text';
      body.text = { body: text };
    }

    try {
      const response = await axios.post(url, body, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });
      return {
        success: true,
        data: response.data,
        messageId: response.data.messages?.[0]?.id
      };
    } catch (error) {
      console.error('WhatsApp send error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data || error.message
      };
    }
  },

  // Send template message
  sendTemplateMessage: async (to, templateName, context = {}) => {
    const phoneNumberId = whatsappService.getPhoneNumberId();
    const accessToken = whatsappService.getAccessToken();

    if (!phoneNumberId || !accessToken) {
      throw new Error('WhatsApp not configured - missing phone number ID or access token');
    }

    const url = `https://graph.facebook.com/v17.0/${phoneNumberId}/messages`;

    const body = {
      messaging_product: 'whatsapp',
      to: to,
      type: 'template',
      template: {
        name: templateName,
        language: { code: 'en_US' },
        context: context
      }
    };

    try {
      const response = await axios.post(url, body, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });
      return {
        success: true,
        data: response.data,
        messageId: response.data.messages?.[0]?.id
      };
    } catch (error) {
      console.error('WhatsApp template send error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data || error.message
      };
    }
  },

  // Get message status
  getMessageStatus: async (messageId) => {
    const url = `https://graph.facebook.com/v17.0/${messageId}`;
    const accessToken = whatsappService.getAccessToken();

    try {
      const response = await axios.get(url, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });
      return {
        success: true,
        data: response.data
      };
    } catch (error) {
      return {
        success: false,
        error: error.response?.data || error.message
      };
    }
  }
};

module.exports = whatsappService;
