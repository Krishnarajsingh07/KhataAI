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

## Core Modules Implemented (Days 1–7)

1. **Authentication (JWT + bcryptjs):** `/api/auth/register`, `/api/auth/login`, `/api/auth/me`
2. **Customer Management:** `/api/customers` — Full CRUD, search, contact/date filters, sorting, pagination, optional phone/email validation (`+91` normalization, 10-digit Indian mobile validation, partial unique index)
3. **Transactions & Credit Ledger:** `/api/transactions` — Credit, Payment, Purchase, Adjustment CRUD, per-customer ledger, and dynamic balance calculation (`Outstanding Balance = Total Credit - Total Payments`)
4. **Smart Payment Reminders & Notifications (Day 7):**
   - **Reminders API (`/api/reminders`):** Create, list (`today`, `upcoming`, `overdue`, `completed`, `cancelled`), customer history, dashboard IST summary (`Good Morning` / `Good Noon`), templates (English & Hindi), mark completed, cancel, prepare channel delivery (`wa.me/91...` links for WhatsApp; SMS/Email template preparation)
   - **Notifications API (`/api/notifications`):** Deduped today, upcoming, overdue, payment received, and reminder completed alerts with mark-read and mark-all-read support
   - **Validation & Business Rules:** Phone and email are optional on customers; reminders require positive customer outstanding balance (`amount <= outstandingBalance`); completing a reminder never modifies transaction balances; full payments automatically resolve active reminders while preserving history.
