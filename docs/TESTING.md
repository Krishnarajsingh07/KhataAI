# KhataAI — Manual Testing Checklist (OTP Login)

This checklist covers the new Email OTP + WhatsApp OTP login flows, plus regression checks for existing password login and forgot password. Use it before any release.

## Prerequisites

1. Backend running locally: `cd server && node server.js` (port 5000).
2. Frontend running locally: `cd client && npm run dev` (port 5173).
3. MongoDB connection configured (`MONGODB_URI` in `server/.env`).
4. Open the app at `http://localhost:5173/login`.
5. Open your browser's DevTools → Console and Network tabs.

> **Env vars required on Render (see section below):**
> `JWT_SECRET`, `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM`, `OTP_TTL_MINUTES`,
> `WHATSAPP_BOT_NUMBER`, `WHATSAPP_WEBHOOK_SECRET`.

---

## Test matrix

| # | Test | Expected result |
|---|------|-----------------|
| **Email OTP — Valid flow** |
| E1 | Click **"Login via Email OTP"**, enter a valid email, click **"Send code to email"** | Modal shows code input; API returns `200` with `success: true`; no OTP in response body; 30s resend cooldown starts |
| E2 | Check email inbox (see Resend section below) | Email arrives with subject "Your Khata AI login code: XXXXXX" and the 6-digit code in the body |
| E3 | Enter the 6-digit code, click **"Verify"** | Redirects to dashboard; token saved in `localStorage`; no console errors |
| E4 | Call a protected route (e.g. `/api/auth/me`) with the returned token | Returns `200` with user data — JWT format identical to password login |
| **Email OTP — Invalid email** |
| E5 | Enter an invalid email (e.g. `not-an-email`) | Inline field error: "Enter a valid email address."; no API call |
| E6 | Leave email blank, click send | Field error shown; no API call |
| **Email OTP — Wrong code** |
| E7 | Request OTP, then enter a wrong 6-digit code | Error: "Invalid OTP. X attempt(s) remaining." |
| E8 | Repeat wrong code until 5 failures | 429 `TOO_MANY_ATTEMPTS`; message: "Too many failed OTP attempts. Please request a new OTP." |
| **Email OTP — Expiry** |
| E9 | Request OTP, wait > 10 minutes (or set `OTP_TTL_MINUTES=1` temporarily) | Verify returns 410 `OTP_EXPIRED`; "OTP has expired. Please request a new OTP." |
| **Email OTP — Rate limit / resend** |
| E10 | Request OTP 4 times for same email within 10 minutes | 4th request → 429 `OTP_RATE_LIMITED` |
| E11 | Click "Resend OTP" before cooldown reaches 0 | Button disabled; countdown shows remaining seconds |
| E12 | Wait for cooldown to reach 0, click "Resend OTP" | New OTP sent; cooldown resets to 30s |
| **Email OTP — Not configured** |
| E13 | Temporarily unset `EMAIL_PROVIDER_API_KEY`, restart server | Request returns 501 `OTP_NOT_CONFIGURED`; UI shows "This login method is temporarily unavailable. Please use password login." |
| **WhatsApp OTP — Valid flow** |
| W1 | Click **"Login via WhatsApp"**, enter a valid 10-digit Indian number (+91), click **"Send code on WhatsApp"** | API returns `200` with `session_id` and `wa_link`; link displayed as "Open WhatsApp & Send Code" button |
| W2 | Click "Open WhatsApp & Send Code" | `window.open(wa_link)` opens `https://wa.me/<BOT_NUMBER>?text=KHATA-LOGIN%20<code>` in a new tab |
| W3 | Scan the terminal QR code with the separate WhatsApp number (see below), send `KHATA-LOGIN <code>` from that number | Bot forwards message; webhook marks session `verified`; polling detect success; redirects to dashboard |
| W4 | Polling verify endpoint every 3s while waiting | Shows "Waiting for verification…" until status changes to `verified` |
| W5 | After successful WhatsApp login, call `/api/auth/me` with the token | Returns `200` — same JWT as password login |
| **WhatsApp OTP — Invalid phone** |
| W6 | Enter invalid phone (letters, <10 digits, not starting 6–9) | Field error: "Enter a valid 10-digit Indian mobile number."; no API call |
| W7 | Leave phone blank | Field error shown; no API call |
| **WhatsApp OTP — Expiry** |
| W8 | Request WhatsApp OTP, wait > 10 minutes, then send `KHATA-LOGIN <code>` | Verify returns 410 `SESSION_EXPIRED`; polling stops; "Code expired, please retry" |
| W9 | Call verify endpoint directly after expiry | 410 `SESSION_EXPIRED` |
| **WhatsApp OTP — Rate limit** |
| W10 | Request WhatsApp OTP 4 times for same phone within 10 minutes | 4th request → 429 `OTP_RATE_LIMITED` |
| **WhatsApp OTP — Not configured** |
| W11 | Temporarily unset `WHATSAPP_BOT_NUMBER`, restart server | Request returns 501 `OTP_NOT_CONFIGURED` |
| **Password login — Regression** |
| P1 | On login page, enter a registered email + password, click **Sign In** | Redirects to dashboard; token saved; user loads |
| P2 | Call `/api/auth/me` with password-login token | Returns `200` — same JWT format/claims as OTP login |
| P3 | Wrong password → 401 "Invalid email or password." | Correct error shown |
| **Forgot password — Regression** |
| F1 | Click **Forgot Password?** link | Navigates to forgot-password flow (existing behavior unchanged) |
| F2 | Submit existing forgot-password form | Existing behavior preserved (no change from OTP work) |
| **Unified session** |
| U1 | Log in via email OTP → save token → call protected route | Works |
| U2 | Log in via WhatsApp OTP → save token → call protected route | Works |
| U3 | Log in via password → save token → call protected route | Works |
| U4 | Confirm all three tokens decode to same shape: `{ id, iss: khataai-api, aud: khataai-web, exp }` | Identical JWT structure across all paths |

---

## How to start the WhatsApp bot (QR scan steps)

1. **Set env vars** in `server/.env`:
   - `WHATSAPP_BOT_NUMBER=91XXXXXXXXXX` (10-digit Indian number, no `+`)
   - `WHATSAPP_WEBHOOK_SECRET=<any strong random string>`
   - `CLIENT_URL=http://localhost:5000` (or your Render URL)
2. **Use a separate WhatsApp number** — not your personal number. Register it on WhatsApp on a secondary phone or WhatsApp Business app.
3. **Start the backend**: `cd server && node server.js`
4. The bot auto-starts on server listen (when `WHATSAPP_BOT_NUMBER` is set). Terminal prints:
   ```
   [WhatsAppBot] Pairing required. Scan the QR code above with your WhatsApp app.
   ```
   A QR code is rendered **in the terminal only** — it is never sent to the frontend.
5. On your WhatsApp device: **Linked Devices → Link a device → Scan the QR code**.
6. Once paired, terminal prints:
   ```
   [WhatsAppBot] Connected as 91XXXXXXXXXX (WhatsApp User)
   [WhatsAppBot] Bot number: 91XXXXXXXXXX
   ```
7. Auth state persists in `server/.wabot_auth_state/` so you don't need to re-scan on every restart (unless WhatsApp invalidates the session).
8. The bot auto-reconnects if the connection drops (5s retry).
9. To test: request WhatsApp OTP from the frontend, copy the `wa_link`, open it, and send `KHATA-LOGIN <code>` from the bot number.

---

## How to test the Resend API key (test email address)

1. Get a free Resend API key at https://resend.com (free tier: 100 emails/day).
2. Add to `server/.env`:
   - `EMAIL_PROVIDER_API_KEY=re_<your_key>`
   - `EMAIL_FROM=Khata AI <onboarding@resend.dev>` (or a verified domain)
   - `OTP_TTL_MINUTES=10`
3. Restart the backend.
4. On the login page, click **"Login via Email OTP"**, enter a real email you control, click **"Send code to email"**.
5. Check that inbox — Resend delivers the OTP email within seconds.
6. Enter the 6-digit code from the email into the verify input and click **"Verify"**.
7. Success → dashboard redirect. Failure → check browser Console and server terminal for errors.
8. To test the "not configured" path, temporarily remove `EMAIL_PROVIDER_API_KEY`, restart, and request an OTP → expect 501 `OTP_NOT_CONFIGURED`.

---

## Render deployment env vars

Set these in the Render dashboard (Environment tab) for the backend service:

| Variable | Value | Required? |
|---|---|---|
| `NODE_ENV` | `production` | Yes |
| `PORT` | (Render injects automatically) | No |
| `HOST` | `0.0.0.0` | No |
| `MONGODB_URI` | your MongoDB Atlas connection string | Yes |
| `JWT_SECRET` | strong random string, ≥ 32 chars | Yes |
| `CLIENT_URL` | `https://khataai-frontend.onrender.com` | Yes |
| `CORS_ORIGINS` | comma-separated allowed origins | No |
| `EMAIL_PROVIDER_API_KEY` | Resend API key | Yes (for email OTP) |
| `EMAIL_FROM` | `Khata AI <onboarding@resend.dev>` or verified domain | Yes (for email OTP) |
| `OTP_TTL_MINUTES` | `10` | Yes (for email OTP) |
| `WHATSAPP_BOT_NUMBER` | `91XXXXXXXXXX` (separate WhatsApp number) | Yes (for WhatsApp OTP) |
| `WHATSAPP_WEBHOOK_SECRET` | strong random string shared with the bot | Yes (for WhatsApp OTP) |

> **Note:** The WhatsApp bot runs inside the backend process. On Render, the terminal/QR code is not directly accessible, so you must pair the bot once via a local terminal or via Render's shell, then the persisted auth state in `.wabot_auth_state/` keeps it connected (unless WhatsApp invalidates the session).

---

## Files touched in this feature

- `client/src/services/authService.js` — added `requestEmailOtp`, `verifyEmailOtp`, `requestWhatsAppOtp`, `verifyWhatsAppOtp`
- `client/src/components/WhatsAppLoginForm.jsx` — NEW
- `client/src/components/EmailOtpLoginForm.jsx` — NEW
- `client/src/pages/LoginPage.jsx` — integrated WhatsApp + Email OTP buttons; old phone-SMS OTP commented out
- `client/src/i18n/translations/auth.js` — new keys in all 5 languages
- `server/services/emailService.js` — Resend provider wrapper (already implemented)
- `server/controllers/emailOtpController.js` — request/verify email OTP (already implemented)
- `server/controllers/whatsappOtpController.js` — request/verify WhatsApp OTP + inbound webhook (already implemented; whitelist + secret-header fix applied)
- `server/services/whatsappBotService.js` — Baileys bot (QR terminal, redaction, auto-reconnect)
- `server/server.js` — wires `whatsappBotService.start()` on listen
- `server/models/OtpCode.js`, `server/models/WhatsAppSession.js` — Mongoose models
- `server/services/authHelpers.js` — `findOrCreateUserByEmail`, `findOrCreateUserByPhone`
- `server/migrations/001_otp_tables.sql` — SQL reference (Mongo used in production)
