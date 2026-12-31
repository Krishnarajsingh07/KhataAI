'use strict';

/**
 * WhatsApp OTP bot service using Baileys (@whiskeysockets/baileys).
 *
 * This bot uses a SEPARATE WhatsApp number (configured via WHATSAPP_BOT_NUMBER
 * env var), NOT your personal number. It pairs by showing a QR code in the
 * terminal that you scan with the target WhatsApp account.
 *
 * It listens to every incoming message. If the text matches "KHATA-LOGIN XXXXXX",
 * it POSTs { from, text } to the backend inbound webhook
 *   POST /api/auth/otp/whatsapp/verify-inbound
 * guarded by WHATSAPP_WEBHOOK_SECRET.
 *
 * Pairing must be done once per number. Auth state is persisted in
 * server/.wabot_auth_state (JSON) so the bot can resume without re-pairing
 * after restarts, as long as WhatsApp does not invalidate the session.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  Browsers,
} = require('@whiskeysockets/baileys');

const AUTH_DIR = path.join(__dirname, '..', '.wabot_auth_state');
const BOT_NUMBER = process.env.WHATSAPP_BOT_NUMBER || '';
const BACKEND_BASE = process.env.CLIENT_URL || 'http://localhost:5000';
const WEBHOOK_URL = `${BACKEND_BASE}/api/auth/otp/whatsapp/verify-inbound`;
const WEBHOOK_SECRET = process.env.WHATSAPP_WEBHOOK_SECRET || '';

let sock = null;
let isPairing = false;
let lastQrCode = null;

function ensureAuthDir() {
  if (!fs.existsSync(AUTH_DIR)) {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
  }
}

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function normalizePhone(input) {
  return String(input || '').replace(/\D/g, '');
}

async function postInbound({ from, text }) {
  const res = await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Webhook-Secret': WEBHOOK_SECRET,
    },
    body: JSON.stringify({
      from: normalizePhone(from),
      text: String(text || '').trim(),
    }),
  });
  return res.ok;
}

async function createSocket() {
  ensureAuthDir();
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);

  sock = makeWASocket({
    printQRInTerminal: true,
    browser: Browsers.macOS('Chrome'),
    auth: state,
  });

  // QR code capture: store latest QR so other services can surface it
  sock.ev.on('connection.update', (update) => {
    const { qr, connection } = update;
    if (qr) {
      isPairing = true;
      lastQrCode = qr;
      console.log('[WhatsAppBot] Pairing required. Scan the QR code above with your WhatsApp app.');
    }
    if (connection === 'open') {
      isPairing = false;
      const me = sock.user;
      console.log(`[WhatsAppBot] Connected as ${me.id} (${me.name || '—'})`);
      console.log(`[WhatsAppBot] Bot number: ${BOT_NUMBER || '(not configured)'}`);
    }
    if (connection === 'close') {
      isPairing = false;
      console.log('[WhatsAppBot] Connection closed — will reconnect.');
      sock = null;
    }
  });

  // Listen to every incoming message
  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const m of messages || []) {
      // Only handle incoming messages (not sent by us), text type
      if (m.key.fromMe) continue;
      if (m.message?.conversation === undefined && m.message?.extendedTextMessage === undefined) continue;

      const text =
        m.message.conversation ||
        m.message.extendedTextMessage?.text ||
        '';

      // Redact the OTP code from logs so it never leaks in plain text.
      // Keep the KHATA-LOGIN marker for debugging but mask the actual code.
      const redactedText = text.replace(/KHATA-LOGIN\s+\S+/i, 'KHATA-LOGIN [REDACTED]');

      const from = m.key.remoteJid ? m.key.remoteJid.replace('@s.whatsapp.net', '') : '';

      // Whitelist: only accept messages from the configured bot number
      if (BOT_NUMBER && normalizePhone(from) !== normalizePhone(BOT_NUMBER)) {
        console.log(`[WhatsAppBot] Ignoring message from non-bot number: ${from}`);
        continue;
      }

      if (!text.includes('KHATA-LOGIN')) continue;

      console.log(`[WhatsAppBot] Received message from ${from}: ${redactedText}`);

      try {
        const posted = await postInbound({ from, text });
        if (posted) {
          console.log(`[WhatsAppBot] Forwarded KHATA-LOGIN from ${from} to backend`);
        } else {
          console.error(`[WhatsAppBot] Backend rejected inbound message from ${from}`);
        }
      } catch (err) {
        console.error('[WhatsAppBot] Failed to forward inbound message:', err.message);
      }
    }
  });

  // Auto-reconnect on disconnect
  sock.ev.on('connection.update', (u) => {
    if (u.connection === 'close') {
      setTimeout(() => {
        if (!sock || sock.destroyed) {
          createSocket().catch((e) => console.error('[WhatsAppBot] Reconnect failed:', e.message));
        }
      }, 5000);
    }
  });

  process.on('SIGTERM', () => {
    sock?.end?.();
    process.exit(0);
  });
}

function getStatus() {
  return {
    connected: sock ? !!sock.user : false,
    pairing: isPairing,
    qrCode: lastQrCode || null,
    botNumber: BOT_NUMBER || null,
  };
}

async function start() {
  if (sock) return getStatus();
  await createSocket();
  return getStatus();
}

async function stop() {
  if (sock) {
    try { sock.end(); } catch {}
    sock = null;
  }
  lastQrCode = null;
  isPairing = false;
  return { stopped: true };
}

module.exports = {
  start,
  stop,
  getStatus,
  sha256,
  normalizePhone,
};
