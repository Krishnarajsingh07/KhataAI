<<<<<<< HEAD
# KhataAI
**Your Digital Khata. Your AI Collection Assistant.**

An AI-powered digital ledger application for Indian shopkeepers, wholesalers, and small businesses.

---

## Technology Stack

| Layer     | Technology                              |
|-----------|-----------------------------------------|
| Frontend  | React 19, Vite, Tailwind CSS v4         |
| Routing   | React Router DOM                        |
| HTTP      | Axios                                   |
| Icons     | Lucide React                            |
| Backend   | Node.js, Express.js                     |
| Database  | MongoDB, Mongoose                       |
| Auth      | JWT, bcryptjs                           |

---

## Installation

### Prerequisites
- Node.js 18+
- MongoDB (local or Atlas)

### Clone & Install

```bash
git clone <repo-url>
cd khataai

# Install frontend dependencies
cd client
npm install

# Install backend dependencies
cd ../server
npm install
```

---

## Running the Project

### Frontend
```bash
cd client
npm run dev
```
Opens at: http://localhost:5173

### Backend
```bash
cd server
npm run dev
```
Runs at: http://localhost:5000

---

## Environment Setup

Copy the example file and fill in your values:

```bash
cd server
cp .env.example .env
```

Edit `server/.env`:
```
PORT=5000
MONGODB_URI=mongodb://localhost:27017/khataai
JWT_SECRET=your_strong_secret_here
CLIENT_URL=http://localhost:5173
```

---

## Health Check

After starting the backend, test with:

```bash
curl http://localhost:5000/api/health
```

Expected response:
```json
{
  "success": true,
  "message": "KhataAI server is running"
}
```

---

## Core Modules Implemented (Days 1–9)

1. **Authentication (JWT + bcryptjs):** `/api/auth/register`, `/api/auth/login`, `/api/auth/me`
2. **Customer Management:** `/api/customers` — Full CRUD, search, contact/date filters, sorting, pagination, optional phone/email validation (`+91` normalization, 10-digit Indian mobile validation, partial unique index)
3. **Transactions & Credit Ledger:** `/api/transactions` — Credit, Payment, Purchase, Adjustment CRUD, per-customer ledger, and dynamic balance calculation (`Outstanding Balance = Total Credit - Total Payments`)
4. **Smart Payment Reminders & Notifications (Day 7):**
   - **Reminders API (`/api/reminders`):** Create, list (`today`, `upcoming`, `overdue`, `completed`, `cancelled`), customer history, dashboard IST summary (`Good Morning` / `Good Noon`), templates (English & Hindi), mark completed, cancel, prepare channel delivery (`wa.me/91...` links for WhatsApp; SMS/Email template preparation)
   - **Notifications API (`/api/notifications`):** Deduped today, upcoming, overdue, payment received, and reminder completed alerts with mark-read and mark-all-read support
   - **Validation & Business Rules:** Phone and email are optional on customers; reminders require positive customer outstanding balance (`amount <= outstandingBalance`); completing a reminder never modifies transaction balances; full payments automatically resolve active reminders while preserving history.
5. **Financial Analytics Dashboard (Day 8):** `/api/analytics` — Financial summary (total credit, payments received, outstanding as of the selected end date, customers, average credit, collection rate), revenue & collection charts (monthly credit vs payment, daily collection trend, monthly outstanding trend, collection rate, credit distribution), customer performance (top outstanding/payments/credit, zero-outstanding, overdue via real reminder due-dates), monthly business reports with month-on-month comparison, payment performance by stored method, and downloadable **PDF report** / **transactions CSV** / **monthly summary CSV**. All endpoints are JWT-protected and scoped to the authenticated user.
   - **Query params:** `range` (`7d` \| `30d` \| `3m` \| `6m` \| `year` \| `custom`, default `30d`); `startDate` + `endDate` (ISO, required when `range=custom`); `month` (`YYYY-MM`, reports only).
   - **Range presets in UI:** Last 7 Days, Last 30 Days, Last 3 Months, Last 6 Months, This Year, Custom Date Range.
   - **Notable dependencies:** `recharts` (client charts), `pdfkit` (server PDF export).
6. **AI Financial Assistant (Day 9):** `/api/assistant` — A **rules-based** assistant (Hindi / English / Hinglish) with **zero mandatory API cost**.
   - **Chat:** `POST /api/assistant/chat` understands flexible phrasing ("Rahul ka balance?", "Rahul par kitna udhar hai?", "What is Rahul's outstanding?", "Aaj kitna paisa aaya?", "Pichle 7 din ka hisaab batao.") via normalized text, language variations, aliases, Devanagari→Latin transliteration and customer-name extraction.
   - **Verified financial queries:** total credit, total payments, outstanding, today's / monthly / last-7-days collection, customer-wise balance, highest outstanding customer, zero-balance customers, pending payments, monthly credit, collection percentage, period comparison (month vs last month), and customer transaction history.
   - **No duplicated math:** the assistant never accesses MongoDB directly — it calls the existing Day 6 / Day 8 calculation services through a single read-only, owner-scoped tool layer, then phrases the already-computed figures.
   - **Conversation context & history:** persistent per-user conversations with follow-up support ("Aur Mohan ka?"), message timestamps, new/clear/delete conversation.
   - **Business insights:** `GET /api/assistant/insights` derives insights (highest outstanding, overdue vs. mere outstanding, collection trend) only from verified data.
   - **Honest provider status:** `GET /api/assistant/meta` reports the active engine; the UI labels replies as rules-engine generated. No external model is claimed unless one is actually configured. The provider abstraction (`server/services/assistant/provider.js`) is ready for a future Gemini/Groq integration, which is **off by default** (optional `AI_ENABLED`, `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` env vars).
   - **Security:** JWT on every route, per-user isolation, owner-verified conversations, rate limiting (30 chats/min), no fabricated figures, no financial writes through chat.
=======
# KhataAI
>>>>>>> 1c6522c70ad237346ae08e5fa6dcd2cc75a75e95
