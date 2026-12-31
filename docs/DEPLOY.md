# KhataAI — Deployment Guide (Render + Email OTP + WhatsApp OTP)

This guide walks through deploying the KhataAI backend + WhatsApp bot on Render, configuring Resend for email OTP, and running the migration.

---

## 1. Resend setup (Email OTP)

1. Go to https://resend.com and sign up for a free account (100 emails/day).
2. In the Resend dashboard → **API Keys** → **Create API Key**. Give it a name (e.g. `khataai-backend`) and copy the key (starts with `re_`).
3. In the Render backend service → **Environment** → add:
   - `EMAIL_PROVIDER_API_KEY=re_<your_key>`
4. Set the sender identity:
   - For testing: `EMAIL_FROM=Khata AI <onboarding@resend.dev>`
   - For production: verify your own domain in Resend, then set `EMAIL_FROM=Khata AI <noreply@yourdomain.com>`
5. Set `OTP_TTL_MINUTES=10`.

> **Note:** `onboarding@resend.dev` only works for sending to your Resend account email. For sending to arbitrary users, you must verify a domain.

---

## 2. WhatsApp bot setup

### 2.1 Prepare a separate WhatsApp number

1. Use a **separate SIM** — NOT your personal number.
2. Install WhatsApp on a secondary phone (or use WhatsApp Business app).
3. Register the number (e.g. `+91 XXXXXXXXXX`).

### 2.2 Deploy the bot as a separate Render service

1. In Render → **New** → **Web Service** → point to the same repo, but:
   - **Root directory:** `server`
   - **Start command:** `node services/whatsappBotService.js` (or a dedicated bot entrypoint)
   - **Instance type:** Free tier is fine for testing
2. Set the bot service env vars:
   - `WHATSAPP_BOT_NUMBER=91XXXXXXXXXX` (10-digit number, no `+`)
   - `WHATSAPP_WEBHOOK_SECRET=<strong random string>` (must match the backend's value)
   - `BACKEND_URL=https://khataai-backend.onrender.com` (your backend URL — no trailing slash)
3. Deploy. The bot will start and print a QR code in the **Render logs**.

### 2.3 Scan the QR code

1. In Render → bot service → **Logs** tab, look for:
   ```
   [WhatsAppBot] Pairing required. Scan the QR code above with your WhatsApp app.
   ```
   A QR code is rendered in the terminal/logs.
2. On your WhatsApp device (the separate number's phone): **Linked Devices → Link a device → Scan the QR code**.
3. Once paired, logs show:
   ```
   [WhatsAppBot] Connected as 91XXXXXXXXXX (WhatsApp User)
   [WhatsAppBot] Bot number: 91XXXXXXXXXX
   ```
4. The bot will auto-reconnect if the connection drops. Auth state persists in `.wabot_auth_state/` so re-scanning is not needed after restarts (unless WhatsApp invalidates the session).
5. The bot forwards incoming messages to `BACKEND_URL/api/auth/otp/whatsapp/verify-inbound` with the `X-Webhook-Secret` header.

---

## 3. Backend env vars (Render)

Set these in the Render backend service → **Environment** tab:

| Variable | Value | Required? |
|---|---|---|
| `NODE_ENV` | `production` | Yes |
| `PORT` | (Render injects automatically) | No |
| `HOST` | `0.0.0.0` | No |
| `MONGODB_URI` | MongoDB Atlas connection string | Yes |
| `JWT_SECRET` | strong random string, ≥ 32 chars | Yes |
| `CLIENT_URL` | `https://khataai-frontend.onrender.com` | Yes |
| `CORS_ORIGINS` | comma-separated allowed origins | No |
| `EMAIL_PROVIDER_API_KEY` | Resend API key (`re_...`) | Yes (email OTP) |
| `EMAIL_FROM` | `Khata AI <onboarding@resend.dev>` or verified domain | Yes (email OTP) |
| `OTP_TTL_MINUTES` | `10` | Yes (email OTP) |
| `WHATSAPP_BOT_NUMBER` | `91XXXXXXXXXX` (same as bot service) | Yes (WhatsApp OTP) |
| `WHATSAPP_WEBHOOK_SECRET` | same as bot service | Yes (WhatsApp OTP) |

> **Important:** `WHATSAPP_BOT_NUMBER` and `WHATSAPP_WEBHOOK_SECRET` must be identical on both the backend and bot services.

---

## 4. Migration (PostgreSQL reference)

> **Note:** KhataAI uses MongoDB/Mongoose in production. The SQL migration file is provided as a reference artifact only. The actual OTP tables are created automatically as Mongoose collections. If you're using PostgreSQL, run:
>
> ```bash
> psql $DATABASE_URL -f migrations/001_otp_tables.sql
> ```
>
> On Render, open the **Shell** tab of the backend service and run the command above. No existing tables are modified — the migration only adds `otp_codes` and `whatsapp_sessions`.

---

## 5. Test after deployment

1. Open the frontend at `https://khataai-frontend.onrender.com/login`.
2. **Test Email OTP:**
   - Click "Login via Email OTP", enter your own email, click "Send code to email".
   - Check your inbox (Resend delivers within seconds).
   - Enter the 6-digit code, click "Verify" → should redirect to dashboard.
3. **Test WhatsApp OTP:**
   - Click "Login via WhatsApp", enter your phone number, click "Send code on WhatsApp".
   - Click "Open WhatsApp & Send Code" → opens WhatsApp with the pre-filled message.
   - Send the message from your phone to the bot number.
   - Wait for "Waiting for verification…" → auto-redirects to dashboard.
4. **Password login regression:**
   - Enter a registered email + password → Sign In → dashboard.
5. **Unified session check:**
   - After each OTP login, call `GET /api/auth/me` with the token → should return `200` with user data.

---

## 6. Troubleshooting

| Symptom | Cause / Fix |
|---|---|
| Email OTP returns 501 `OTP_NOT_CONFIGURED` | `EMAIL_PROVIDER_API_KEY` not set or invalid |
| Email not arriving | Check Resend dashboard → Logs; verify `EMAIL_FROM` domain |
| WhatsApp OTP returns 501 `OTP_NOT_CONFIGURED` | `WHATSAPP_BOT_NUMBER` not set |
| WhatsApp OTP stuck on "Waiting for verification…" | Bot not connected, or message not sent, or webhook secret mismatch |
| Webhook returns 403 | `WHATSAPP_WEBHOOK_SECRET` mismatch between bot and backend |
| Webhook returns 401 | Pre-existing: JWT `protect` runs before signature check — fix middleware ordering |
| Bot QR code not appearing in logs | Bot service not started, or `WHATSAPP_BOT_NUMBER` not set |
| Bot disconnected after a few days | WhatsApp invalidated the session — re-scan QR |
| Login page shows "OTP service is not configured" | Backend env vars missing — check Render Environment tab |

---

## 7. Security checklist

- [ ] `JWT_SECRET` is ≥ 32 chars and not committed to git
- [ ] `WHATSAPP_WEBHOOK_SECRET` is a strong random string
- [ ] `EMAIL_PROVIDER_API_KEY` is only in Render env, never in code
- [ ] OTPs are stored as SHA-256 hashes (not plain text)
- [ ] OTPs are never logged in console
- [ ] WhatsApp bot uses a **separate** number (not personal)
- [ ] QR code appears only in terminal/logs, never in the frontend
- [ ] Bot number whitelist is active on the inbound webhook
- [ ] Rate limits are enforced (email 3/10min, phone 3/10min, IP 10/hr)
- [ ] Max 5 OTP attempts before lockout
