# KhataAI — Project Status

## Project Overview
AI-powered digital ledger (Khata) for Indian shopkeepers and small businesses.
Built with React + Vite (frontend) and Node.js + Express + MongoDB (backend).

---

## ✅ Completed (Business-Specific Modules, Equipment & Full Billing/Financial Isolation)

Every business now has its own **operational structure, modules, billing system and terminology**. Shop data (products/inventory) and tractor data (equipment/usage) can never mix, and every financial figure is computed per business.

**Business-type abstraction (single source of truth):**
- [x] `server/config/businessModules.js` + `client/src/config/businessModules.js` — shared data-only config exporting 3 business types (`agricultural_shop`, `grocery_shop`, `tractor_business`) derived from the 9 legacy `Business.category` values, plus `MODULES_BY_TYPE`, `TERMINOLOGY_BY_TYPE`, `billTypeForBusinessType`, `modulesForType`, `terminologyForType`, `isModuleEnabled`
- [x] Shops get `inventory` + `productSales` modules (never `equipment`); tractor businesses get `equipment` (never `inventory`/`productSales`); the common ledger/billing modules are shared
- [x] Terminology is per-type (Products/Items/Stock vs Equipment/Machinery/Working Hours); tractor labels never contain the words "product" or "inventory"

**Billing isolation (Phase 3):**
- [x] `server/models/Bill.js` — every bill carries `owner`, `business`, `billType` (`shop`|`tractor`), `customer`, line items, totals + payment fields; index `{ owner, business, billType, status }`; a tractor line references `equipment`+`equipmentName`+`servicePerformed`, a shop line references `service`+`serviceName`; a line needs a product **or** an equipment reference
- [x] Each business retrieves only its own bills (`businessFilter` merged into every query)

**Equipment management (Phase 4):**
- [x] `server/models/Equipment.js` — independent, business-scoped fleet records (name, type, optional registration number, hourly rate, fixed service rate, status `available|in_use|maintenance`); name unique per `{owner,business}`
- [x] `server/models/EquipmentUsage.js` — business- and equipment-scoped usage records (unit `hour|day|trip|acre|fixed`)
- [x] `server/controllers/equipmentController.js` + `server/routes/equipment.js` — full CRUD, strictly business-scoped

**Scoping middleware (Phase 6/7):**
- [x] `server/middleware/businessScope.js` — `attachBusinessScope` resolves the business from query→body→`x-business-id` header and **verifies ownership** (400 malformed id, 404 missing, **403 foreign business**); `businessFilter(req)` returns `{}` for legacy unscoped clients or `{ business }` when scoped
- [x] Client sends `x-business-id` automatically from `localStorage.activeBizId` (axios interceptor), and `DashboardLayout` remounts the page on switch (`key={version}`) so no stale state is shown

**Financial isolation (Phase 5):** `scope` threaded through every financial surface so figures are never combined across businesses:
- [x] `server/services/analyticsService.js` (overview/monthly/daily/customers/collections/reports/available-months)
- [x] `server/services/equipmentAnalyticsService.js` and `server/services/productSalesService.js`
- [x] Controllers pass `businessFilter(req)`; routes `/api/analytics`, `/api/equipment-analytics`, `/api/product-sales` now use `attachBusinessScope` (alongside billing, equipment, customers, transactions, inventory, expenses)

**Frontend business switching:**
- [x] `client/src/pages/CreateBillPage.jsx` — switches between a product selector (shop) and an equipment selector + "Service Performed" + billing-unit input (tractor); subtotal/titles/labels are terminology-driven
- [x] `client/src/pages/SmartBillingPage.jsx` — catalogue title, empty states and "Total Sales"/"Total Tractor Billing" are business-aware
- [x] `client/src/context/BusinessContext.jsx` — exposes `businessType`, `modules`, `terminology`, `isTractor`, `billType`, `version`, `switching`

**Bug fixes:**
- [x] `Bill` and `Business` `pre('validate')` hooks were callback-style and silently threw `next is not a function` under the installed Mongoose/Kareem; converted to synchronous hooks (this had also affected real bill creation)

**Verification:**
- [x] `server/tests/businessIsolation.test.js` — deterministic suite (no DB/network): module gating, terminology, bill-type mapping + schema guarantees, equipment/usage/equipment-vs-inventory separation, cross-business customer independence, scoping middleware, and 401 on every business-scoped API (incl. the newly-scoped analytics routes)
- [x] Full server suite `npm test` → **50 passed, 0 failed**; client `npm run build` → passed
- [x] No existing records are deleted or rewritten; records without a `business` remain valid (legacy/unscoped)

---

## ✅ Completed (Phase 4 — OCR / Document Recognition)

Bill & payment-screenshot **recognition with human review**. Recognition is **inert**: extracting or reviewing a document never creates a bill, a transaction or a payment. Only an explicit bill confirmation writes money, and a **payment screenshot can never be auto-confirmed**. Values that were not recognised are left empty — nothing is invented or defaulted.

**Backend (`server/`):**
- [x] `server/services/ocr/ocrProvider.js` — Optional external **vision** provider mirroring `assistant/provider.js`. Reports `engine: 'text-rules'` unless `AI_ENABLED` + `AI_API_KEY` + `AI_PROVIDER` are all set. Reuses the existing `axios` dependency (no new packages); the API key is never returned. `recognize()` returns `{ ok:false, configured:false }` when unconfigured and never fabricates output
- [x] `server/services/ocr/ocrService.js` — Pure (`no DB / no I/O`) recogniser: deterministic **text-rules** engine (`,₹ / Rs / INR`, lakh grouping, day-first + ISO + month-name dates, GST/discount/subtotal/grand-total labels, UPI/NEFT/cheque/cash method detection, payment-status detection, line-item parsing) + `reconcileLineItems` (`quantity × rate`, `derived`/`mismatched`, `totalsMatch`) + `matchCustomer` (phone-exact wins, ambiguity surfaced) + `suggestProducts` (token scoring, `confident` flag) + `normalizeProviderResult` + `finalize` (missing/uncertain warnings, honest `overallConfidence`) + `unavailableResult`
- [x] `server/services/ocr/ocrPipeline.js` — Orchestration: `runExtraction` (vision → text-rules → honest `not_configured`/`no_input`/`provider_failed`), `buildMatches` (owner-scoped, read-only), `buildDedupeKey` (content fingerprint), `applyExtraction`/`serializeOcr`, `extractFromDocument`, and `confirmBill`
- [x] `server/controllers/ocrController.js` — Thin handlers with `checkDB` 503 guard and a consistent error envelope; exports `extractionForBuffer` for upload-time OCR
- [x] `server/routes/ocr.js` — Protected `/api/ocr` router (`protect` on every route + DB-ready guard); per-user rate limiters (30/min) on extract/confirm
- [x] `server/app.js` — Mounted `/api/ocr`
- [x] `server/models/Document.js` — Added the `ocr` sub-document (`status`, `engine`, `providerLabel`, `language`, `documentKind`, `confidence`, `warnings`, `fields`, `lineItems`, `customer`, `processedAt`, `dedupeKey`, `confirmedBill`, `confirmedAt`) + index `{ owner: 1, 'ocr.dedupeKey': 1 }`
- [x] `server/controllers/documentController.js` — Opt-in upload-time OCR (`runOcr`), never fatal; `sanitize()` now returns the `ocr` block
- [x] No new runtime npm dependency was required

**Frontend (`client/`):**
- [x] `client/src/services/ocrService.js` — Axios wrappers for `getMeta`, `extractDocument`, `reviewDocument`, `extractBill`, `extractPayment`, `matchCustomer`, `matchProducts`, `confirmBill`
- [x] `client/src/components/documents/OcrReviewModal.jsx` — Review & correction UI: scan/rescan, editable extracted fields, line items with best-match pre-selection (★), customer picker, total reconciliation warnings, and a confirm action. Payment screenshots show a safety notice and **no confirm button**
- [x] `client/src/components/documents/DocumentPreviewModal.jsx` — "Scan" action that opens the review modal
- [x] `client/src/components/documents/DocumentsPanel.jsx` — Wired the review modal into the gallery/preview flow
- [x] `client/src/i18n/translations/ocr.js` — New `ocr` namespace in all 5 languages (`en/hi/hinglish/mr/gu`), registered in `translations/index.js`

**OCR APIs (all JWT-protected):**

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/ocr/meta` | Provider status + supported document types + safety note (no secrets) |
| POST | `/api/ocr/bills/extract` | Extract a bill (by `documentId`, inline `data` URL or pasted `text`); rejects `payment_screenshot` |
| POST | `/api/ocr/payments/extract` | Extract a payment screenshot; returns `paymentConfirmation:{allowed:false}` |
| POST | `/api/ocr/documents/:id/extract` | Recognise an uploaded document and persist the review block |
| GET | `/api/ocr/documents/:id/review` | Load the stored review + fresh customer/product matches |
| POST | `/api/ocr/match/customer` | Match a name/phone against the owner's customers |
| POST | `/api/ocr/match/products` | Suggest catalogue services for extracted line items |
| POST | `/api/ocr/bills/confirm` | Confirm a reviewed bill → creates the real Bill via the shared bill engine (rate-limited 30/min) |

**Safety guarantees:**
- **No fabrication** — unrecognised fields stay empty (`''`/`null`) and are flagged `missing:*`; low-confidence values are flagged `uncertain:*`; line/total discrepancies are reported (`line_items_mismatch`, `totals_mismatch`) rather than "fixed"
- **Inert recognition** — extract/review never write money
- **Payment safety (3 layers)** — `extractBill` rejects payment docs; `extractPayment` + `getDocumentReview` return `paymentConfirmation:{allowed:false, reason:'payment_screenshots_never_auto_confirm'}`; `ocrPipeline.confirmBill` throws `400` for payment docs; the UI hides the confirm button for payments
- **No duplicate bills** — `confirmBill` rejects an already-confirmed document (`409`) and a content-duplicate (`409`) via `ocr.dedupeKey`
- **Reuses existing billing/inventory** — confirmation delegates to `billService.createBillForUser` (transaction + credit/payment ledger entries + `inventoryService.applyStockForBill`), so no duplicated money/stock logic

**Verification (Phase 4):**
- [x] `node --check` on all touched server files → syntax OK; `require('./app')` loads → `APP_OK`
- [x] Client `npm run build` → passed; `npx eslint` on all touched client files → 0 problems
- [x] `server/tests/ocr.test.js` — **13 new deterministic tests** (currency/date parsing, bill + payment extraction, honest empty-field behaviour, reconciliation, matching, dedupe, provider-config detection, `/api/ocr` mount + `protect`); no DB or network required
- [x] Full server suite `npm test` → **18 passed, 0 failed** (no regressions); no temporary records were created (all OCR tests are offline)

---

## ✅ Completed (Phase 5 — Smart Payment Reminder System)

Advanced, **configurable** automatic payment reminders that **reuse** the existing Day 7 Reminder / Notification / Customer / Transaction / Bill infrastructure and the existing WhatsApp (Meta Cloud API) + SMS (MSG91 / 2Factor) integrations. **Nothing is simulated**: unconfigured or unconsented sends return honest `{ success:false, configured:false, reason }`, and no customer message is ever sent without owner permission + customer consent.

**Audit (reused, not duplicated):**
- `Reminder` model + `reminderService` (IST helpers, balance map, `syncOwnerReminders`, dashboard summary) — **extended**, not replaced
- `Notification` model (partial unique `dedupeKey` index) — **reused** for dedupe semantics
- `PaymentPromise` model — **extended** with `followUpNotes`
- `whatsappService` (real Meta Cloud API, `graph.facebook.com/v17.0`) — **reused**; throws when unconfigured
- `otpProvider` SMS config (MSG91 / 2Factor, secret redaction) — **reused** by the new `smsService`
- `Customer` / `Transaction` / `Bill` / `User` — read-only reuse for balances, bills and business name

**Backend (`server/`):**
- [x] `server/models/ReminderSchedule.js` — Per-owner automatic-reminder rules (`enabled`, `beforeDue`, `onDue`, `afterDue`, `dailyOverdue`, `weeklyFollowUp`, `customSchedules`, `defaultChannel`, `defaultLanguage`, `quietHours`, `lastRun*`); unique `owner` index; exports `SCHEDULE_CHANNELS`, `SCHEDULE_LANGUAGES`, `isValidTimeOfDay`
- [x] `server/services/reminderSchedulerService.js` — IST scheduling (`computeScheduledAtIST`, `computeTodayAtIST`, `minutesOfDay`, `isInQuietHours`), `buildAutoTriggers` (relative + recurring planning within a horizon, **no back-fill** of past days), `resolveCustomerDueDate`, `runOwnerReminderAutomation` (dry-run aware, dedupe-safe), `getOwnerDeliveryStats`, `getPromiseOverview`, `getCollectionOverview`
- [x] `server/services/reminderMessagingService.js` — Deterministic **AI Reminder Assistant** `generateReminderMessage` (English / Hindi / Hinglish, `mr`/`gu`→Hindi fallback, omits missing fields instead of inventing them), `checkSendPermission` (owner preference + customer consent/opt-out gate), `dispatchReminder` (injectable transport; real WhatsApp + SMS only)
- [x] `server/services/smsService.js` — `readSmsConfig`, `describeSmsProvider`, `normalizeRecipient`, `sendTransactionalSms` reusing the existing MSG91 / 2Factor config; reports `configured:false` honestly when unset
- [x] `server/models/PaymentPromise.js` — **Extended** with `followUpNoteSchema` / `followUpNotes` (statuses unchanged)
- [x] `server/controllers/reminderController.js` — **Extended** with `getSchedule`, `updateSchedule` (full validation), `runAutomation`, `getDeliveryStatistics`, `generateReminderDraft` (AI, permission-gated), `sendReminder` (real consent-gated delivery); `dashboard-summary` enriched with `paymentsDueToday`, `overduePayments`, `upcomingReminders`, missed/pending/fulfilled/upcoming promises, `successfulCollections`, `deliveryStats`
- [x] `server/controllers/paymentPromiseController.js` — **Extended** with `summary` (pending/fulfilled/missed/upcoming), `addNote` (1–1000 chars), `destroy`, and a shared `serializePromise`
- [x] `server/routes/reminders.js` — Registered `/delivery-stats`, `/schedule` (GET/PUT), `/run-automation`, `/generate-message`, `/:id/send`
- [x] `server/routes/paymentPromises.js` — Registered `/summary`, `/:id/notes`, `/:id`
- [x] `server/routes/whatsapp.js` — **Rewritten** to be honest: `GET /status` (configured/disconnected report), `POST /connect` (200 if configured else **501**, never fakes), `POST /disconnect` (**501**), real `send-text`/`send-template`, `status/:messageId`, owner-scoped `send-reminder` (consent-gated via `dispatchReminder`), owner-scoped `GET /consent/:customerId`
- [x] `server/.env.example` — Documented `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_VERIFY_TOKEN`, `MSG91_SMS_TEMPLATE_ID`, `SMS_SENDER_ID`
- [x] No new runtime npm dependency was required (reused `axios`)

**Frontend (`client/`):**
- [x] `client/src/pages/RemindersPage.jsx` — Added a collapsible **Automatic Reminders** panel (enable, before/on/after due, daily-overdue, recurring follow-up, quiet hours, message language) with `Save schedule`, `Preview` (dry run) and `Run now`
- [x] `client/src/components/reminders/ReminderDetailModal.jsx` — Added the **AI Reminder Assistant** (draft with a chosen language, shows the honest sending-permission result) and a real **Send now** action
- [x] `client/src/services/reminderService.js` — Added `getDeliveryStats`, `getSchedule`, `updateSchedule`, `runAutomation`, `generateMessage`, `send`
- [x] `client/src/services/paymentPromiseService.js` — Added `getSummary`, `addNote`, `delete`
- [x] `client/src/pages/PaymentPromisesDashboard.jsx` — Added a promise overview strip (Upcoming / Missed / Fulfilled / Pending) and follow-up notes (list + add) per promise
- [x] `client/src/pages/WhatsAppSettingsPage.jsx` — Rewritten as a truthful status page (connection + required env vars + WhatsApp delivery stats)
- [x] `client/src/i18n/translations/reminders.js` — Added the new Phase 5 keys in all 5 languages (`en/hi/hinglish/mr/gu`)

**Phase 5 APIs (all JWT-protected):**

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/reminders/schedule` | Load the owner's automatic-reminder rules |
| PUT | `/api/reminders/schedule` | Update automatic-reminder rules (validated) |
| POST | `/api/reminders/run-automation` | Run the scheduler now (`dryRun` supported) |
| GET | `/api/reminders/delivery-stats` | Reminder delivery statistics |
| POST | `/api/reminders/generate-message` | AI Reminder Assistant draft (+ permission) |
| POST | `/api/reminders/:id/send` | Real, consent-gated delivery (WhatsApp / SMS / in-app) |
| GET | `/api/payment-promises/summary` | Pending / fulfilled / missed / upcoming promises |
| POST | `/api/payment-promises/:id/notes` | Append a follow-up note |
| DELETE | `/api/payment-promises/:id` | Delete a promise (owner-verified) |
| GET | `/api/whatsapp/status` | Honest WhatsApp configuration status |
| POST | `/api/whatsapp/connect` \| `/disconnect` | 501 when the provider is not configured (never faked) |
| GET | `/api/whatsapp/consent/:customerId` | Owner-scoped consent / opt-out state |

**Safety guarantees:** no duplicate reminders (active `{owner,customer,type,channel,IST-day}` check + partial-unique notification dedupe); every query owner-scoped (`403` on cross-owner); real WhatsApp/SMS only (unconfigured → honest failure, **never a simulated success**); WhatsApp requires recorded consent and no opt-out; the AI assistant only drafts — it never auto-sends.

**Verification (Phase 5):**
- [x] `server/tests/reminders.test.js` — **13 new deterministic tests** (33 total in the suite): IST boundaries across the UTC-midnight gap, `computeScheduledAtIST`/`computeTodayAtIST`, overnight quiet hours, `buildAutoTriggers` planning + no-back-fill, `generateReminderMessage` (en/hi/hinglish + `mr→hi` fallback + missing-field omission), `checkSendPermission` consent gating, `dispatchReminder` WhatsApp/SMS with an injected transport (delivered / rejected / unconfigured-throw), `smsService` MSG91 + 2Factor with secret redaction, schema dedupe/owner guarantees, and route-mount + `401` auth protection. **Messaging is mocked only** — no real customer message is sent in tests
- [x] Full server suite `npm test` → **33 passed, 0 failed**
- [x] Client `npm run build` → **passed** (`3187` modules); no temporary records created

---

## ✅ Completed (Day 9 — AI Financial Assistant)

A **rules-based** financial assistant (Hindi / English / Hinglish) with **zero mandatory API cost**. The assistant **never computes money itself** — it detects intent, then calls the existing Day 6 / Day 8 calculation services and phrases the already-computed figures. **The AI layer never touches MongoDB directly;** all data access is funneled through a single read-only, owner-scoped tool module.

**Backend (`server/`):**
- [x] `server/services/assistant/assistantTools.js` — The **only** data-access layer for the assistant. Read-only, always `owner`-scoped, reuses `analyticsService` + `reminderService` (no duplicated transaction math). Exports `todayRange`, `last7Range`, `defaultRange`, `monthRange`, `currentMonthInfo`, `previousMonthInfo`, `listCustomers`, `countCustomers`, `getLifetimeTotals`, `getTodayCollection`, `getLast7DaysCollection`, `getMonthlyCollections`, `getCustomerAnalytics`, `getHighestOutstandingCustomer`, `getZeroBalanceCustomers`, `getPendingPayments`, `getCustomerBalance`, `getCustomerLastPayment`, `getCustomerTransactions`, `getLastPaymentMap`, `getMonthComparison`, `getInsights`
- [x] `server/services/assistant/nlu.js` — Pure, dependency-free NLU (no DB): normalization, Devanagari→Latin transliteration (so Hindi names/questions match Latin data), language detection (`hi`/`en`/`hinglish`), range detection (`today`/`last7`/`month`/`prev_month`), customer-name extraction, follow-up detection, and 20-intent `detectIntent` with a fallthrough (stated period → that period's collection; generic "collection" → this month; credit wording → total credit)
- [x] `server/services/assistant/formatter.js` — Phrases already-computed figures into natural Hindi / English / Hinglish, plus structured `cards` and `customers` for the UI (`₹` + `Intl.NumberFormat('en-IN')`)
- [x] `server/services/assistant/provider.js` — Env-driven provider abstraction. Reports `engine: 'rules-engine'`, `externalModelConnected: false`, `label: 'KhataAI rules engine — no external AI model connected'` unless a future provider is configured. **No hardcoded keys; never pretends an external model is connected.**
- [x] `server/services/assistant/assistantService.js` — Orchestration: conversation create/get, message persistence, history limit (60), message max length (500), the `runIntent` switch, follow-up context resolution, `SUGGESTIONS`, and `chat()`/`getInsightsForUser()`
- [x] `server/models/Conversation.js` — Per-user conversation (`owner` index, `title`, `lastMessageAt`, `messageCount`, `context` {`lastIntent`,`lastCustomerId`,`lastCustomerName`,`lastRangeKey`,`lastLanguage`}), index `{ owner: 1, lastMessageAt: -1 }`
- [x] `server/models/ChatMessage.js` — Per-user message (`owner`, `conversation` indexes, `role` [`user`,`assistant`], `content`, `intent`, `language`, `source`, `data`), index `{ owner: 1, conversation: 1, createdAt: 1 }`
- [x] `server/controllers/assistantController.js` — 7 handlers (`chat`, `listConversations`, `getConversation`, `deleteConversation`, `clearConversation`, `getInsights`, `getMeta`) with `checkDB` 503 guard and consistent error envelope
- [x] `server/routes/assistant.js` — Protected `/api/assistant` router: `protect` on every route, DB-ready guard, per-user chat rate limiter (30 req/min)
- [x] `server/app.js` — Mounted `/api/assistant`
- [x] `server/.env.example` — Documented the all-optional Day 9 AI block (`AI_ENABLED`, `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`)
- [x] No new runtime npm dependency was required (Node's global `fetch` is available for a future provider)

**Frontend (`client/`):**
- [x] `client/src/utils/assistant.js` — Day 9 design tokens (Deep Emerald `#064E3B`, Dark Emerald `#022C22`, Champagne Gold `#D4AF70`, Warm White `#FAFAF7`, Dark Text `#1F2937`), card/insight tone maps, IST time + relative-time formatters, intent & language labels
- [x] `client/src/services/assistantService.js` — Axios wrappers for `getMeta`, `getInsights`, `sendMessage`, `getConversations`, `getConversation`, `deleteConversation`, `clearConversation`
- [x] `client/src/components/assistant/ChatMessage.jsx` — User & assistant bubbles, financial **summary cards**, clickable customer chips → existing `/customers/:id` ledgers, IST timestamp, intent badge
- [x] `client/src/components/assistant/SuggestedQuestions.jsx` — "Try asking" chip list from the server suggestions
- [x] `client/src/components/assistant/InsightPanel.jsx` — Automatic business insights with tone colors, loading skeleton and empty state
- [x] `client/src/components/assistant/ConversationSidebar.jsx` — New conversation, conversation list (relative time + message count), delete, active highlight
- [x] `client/src/pages/AssistantPage.jsx` — Dedicated AI Assistant page (`/assistant`): conversations column, honest **"Rules engine"** badge + engine label, empty-state welcome with insights + suggestions, message thread with typing indicator, composer; responsive layout
- [x] `client/src/App.jsx` & `client/src/layouts/DashboardLayout.jsx` — Added the `/assistant` route, the **AI Assistant** sidebar item, and the breadcrumb label

**Assistant APIs (all JWT-protected):**

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/assistant/meta` | Suggested questions + provider status (`engine`, `label`, `externalModelConnected`) — no secrets |
| GET | `/api/assistant/insights` | Automatic business insights (verified data only) |
| POST | `/api/assistant/chat` | Send a message → NLU → verified query → natural-language reply (rate-limited 30/min) |
| GET | `/api/assistant/conversations` | List the authenticated user's conversations |
| GET | `/api/assistant/conversations/:id` | Load one conversation with its messages |
| DELETE | `/api/assistant/conversations/:id` | Delete a conversation (owner-verified) |
| POST | `/api/assistant/conversations/:id/clear` | Clear a conversation's messages (keeps a fresh thread) |

**Supported question types (intents):** total credit, total payments, outstanding balance, today's collection, monthly collection, last-7-days collection, customer-wise balance, highest outstanding customer, zero-balance customers, pending payments, monthly credit, collection percentage, period comparison (month vs last month), customer transaction history, customer last payment, business insights, greeting, help, and unknown (asks the user to rephrase).

**Financial formulas (reused, not re-implemented):**
- Total Credit = Σ `amount` where `type == 'credit'` (range); Total Payments = Σ `amount` where `type == 'payment'` (range)
- Outstanding Balance = cumulative (Σ credit − Σ payment) up to the selected end date — a **STOCK**, computed via the existing `analyticsService` `$facet` scan (never duplicated in the assistant)
- Collection % = (Total Payments ÷ Total Credit) × 100 (0 when credit = 0); MoM change reuses `analyticsService.pctChange`
- Overdue vs. mere outstanding: an overdue customer has an **active reminder** (`pending`/`scheduled`/`sent`) with a `dueDate` before today IST **and** outstanding > 0 — insights distinguish the two
- `purchase`/`adjustment` transactions never affect balances (history only)

**Security:** JWT `protect` on every `/api/assistant` route; every query scoped to `req.user._id` (a frontend-supplied `userId` is never trusted); customer references are resolved against the user's own customers (ambiguous/unknown names ask for clarification); conversations and messages carry `owner` and are owner-filtered on read/delete/clear; chat is rate-limited (30/min); message length capped (500) and history limited (60); no arbitrary DB queries, no keys exposed, no transaction/ledger writes through chat.

**Verification (Day 9):**
- [x] `node --check` on all new/edited backend files passed (syntax OK)
- [x] Client ESLint `npm run lint` → **0 problems** (0 errors, 0 warnings)
- [x] Client Vite production build `npm run build` → **passed** (`2919` modules)
- [x] Live assistant API suite against MongoDB Atlas → **55 assertions passed, 0 failed** — covering the 12 required questions plus Hindi/English/Hinglish variants, follow-up context ("Aur Mohan ka?"), record limits, zero-payments/collection-percentage math, cross-user access, unauthorized 401, empty message/validation, and empty-database safety. All seeded test data was removed afterwards.

---

## ✅ Completed (Day 8 — Financial Analytics Dashboard)

**Backend (`server/`):**
- [x] `server/utils/analyticsDate.js` — IST (`Asia/Kolkata`) date utilities and range resolvers (`resolveRange`, `resolveMonth`, `serializeRange`, `enumerateMonths`, `enumerateDays`, `addMonthsToIST`) with validation (custom range requires both dates, start ≤ end, 5-year cap, `YYYY-MM` month format)
- [x] `server/services/analyticsService.js` — Aggregation service: single-pass `$facet` balance scan (`period` vs `opening`) so outstanding is a **STOCK as of the selected end date**, gap-free monthly/daily series, reminder-based customer due status, payment-method collection breakdown, and month-over-month reports with safe percentage changes
- [x] `server/services/analyticsExportService.js` — CSV builders (transactions, monthly summary) with UTF-8 BOM + CRLF and a PDFKit report builder rendering Financial Overview, Payment Performance, Customer Performance and Monthly Statistics sections (page-numbered footer)
- [x] `server/controllers/analyticsController.js` — Six analytics handlers + three export handlers with `checkDB` 503 guard, query validation (400), a consistent response envelope, and `Content-Disposition` download headers
- [x] `server/routes/analytics.js` — Protected `/api/analytics` router: JWT `protect` on every route, DB-connection guard, and a per-user rate limiter on exports
- [x] `server/app.js` — Mounted `/api/analytics`
- [x] Dependency: `pdfkit` added to `server/package.json`

**Frontend (`client/`):**
- [x] `client/src/utils/analytics.js` — Day 8 design tokens (Deep Emerald `#064E3B`, Dark Emerald `#022C22`, Champagne Gold `#D4AF70`, Warm White `#FAFAF7`, Dark Text `#1F2937`), range presets, chart palette, compact INR/percent formatters
- [x] `client/src/services/analyticsService.js` — Axios wrappers for the six analytics endpoints + three blob exports (reads the server filename from `Content-Disposition`)
- [x] `client/src/components/analytics/RangeFilter.jsx` — Six presets (Last 7 Days / 30 Days / 3 Months / 6 Months / This Year / Custom Range) with custom date inputs
- [x] `client/src/components/analytics/AnalyticsKpiCards.jsx` — Six financial KPI cards with loading skeletons and an error state
- [x] `client/src/components/analytics/AnalyticsCharts.jsx` — Recharts cards (Monthly Credit vs Payment, Daily Collection Trend, Monthly Outstanding Trend, Collection Rate, Credit Distribution) with loading/empty/error/retry states and rich tooltips
- [x] `client/src/components/analytics/CustomerAnalytics.jsx` — Tabbed tables (Top Outstanding, Top Payments, Highest Credit, Zero Outstanding, Overdue) with a View Ledger action that navigates to the existing `/customers/:id` ledger page
- [x] `client/src/components/analytics/PaymentPerformance.jsx` — Collection mix (only genuinely stored methods), collection %, pending amount, credit-to-payment ratio, and a customer-wise table
- [x] `client/src/components/analytics/MonthlyReport.jsx` — Month selector, metrics with month-on-month comparison badges (`New vs ₹0` when the previous month is zero), and the highest collection day
- [x] `client/src/pages/AnalyticsPage.jsx` — Financial Analytics dashboard (`/analytics`) composing KPI cards, charts, customer analytics, payment performance and the monthly report with range filtering, refresh and export buttons
- [x] `client/src/App.jsx` & `client/src/layouts/DashboardLayout.jsx` — Added the `/analytics` route and enabled the sidebar **Reports** item
- [x] Dependency: `recharts` added to `client/package.json`

**Analytics APIs (all JWT-protected):**

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/analytics/overview` | KPI totals + outstanding as of the selected end date |
| GET | `/api/analytics/monthly` | Gap-free monthly credit / payment / outstanding / collection-rate series |
| GET | `/api/analytics/daily` | Daily credit / payment series + peak collection day |
| GET | `/api/analytics/customers` | Top outstanding / payments / credit, zero-outstanding, overdue |
| GET | `/api/analytics/collections` | Payment-method breakdown, pending, ratios, customer performance |
| GET | `/api/analytics/reports` | Monthly business report + month-on-month comparison |
| GET | `/api/analytics/export/transactions` | CSV of real transactions |
| GET | `/api/analytics/export/monthly` | CSV monthly summary |
| GET | `/api/analytics/export/report` | PDF financial report |

**Query parameters:** `range` (`7d` \| `30d` \| `3m` \| `6m` \| `year` \| `custom`, default `30d`), `startDate` + `endDate` (ISO, required when `range=custom`), and `month` (`YYYY-MM`, reports only). Every endpoint requires `Authorization: Bearer <JWT>`.

**Response format:** `{ success: true, range: {...}, overview|months|days|... }` on success and `{ success: false, message }` on error (400 validation, 401 auth, 503 DB down, 500 unexpected).

**Financial formulas (consistent with the Day 6 balance logic):**
- Total Credit = Σ `amount` where `type == 'credit'` inside the range
- Total Payments = Σ `amount` where `type == 'payment'` inside the range
- Outstanding Balance = cumulative (Σ credit − Σ payment) up to the selected **end** date — a STOCK, not the in-range flow
- Average Credit / Customer = Total Credit ÷ Total Customers (0 when there are no customers)
- Collection Rate = (Total Payments ÷ Total Credit) × 100 (0 when Total Credit = 0)
- MoM change % = (current − previous) ÷ |previous| × 100; reported as `available:false` / `changePct:null` when the previous period is 0
- `purchase` and `adjustment` transactions never affect balances (history only)

**Security:** every query is scoped to `req.user._id` (a frontend-supplied `userId` is never trusted); exports are restricted to the authenticated user; invalid JWT → 401; invalid/missing date parameters → 400; empty datasets return safe zeros; zero credit never divides by zero.

**Verification (Day 8):**
- [x] 69 live analytics assertions passed against MongoDB Atlas (overview math, as-of-end outstanding, user isolation, 401/400 validation, monthly/daily series, overdue via real reminder due-dates, collection methods, reports + zero-previous-month handling, empty dataset safety, CSV/PDF exports with `%PDF` magic and no cross-user leakage)
- [x] Backend `node --check` on all new files + app load passed
- [x] Client ESLint (0 errors, 0 warnings) & Vite production build passed (`2912` modules)

---

## ✅ Completed (Day 7 — Smart Payment Reminder & Notification System)

**Backend (`server/`):**
- [x] `server/models/Customer.js` & `server/config/db.js` — Made `phone` and `email` optional on customers while strictly validating non-empty 10-digit Indian mobile numbers (`/^[6-9]\d{9}$/`) and valid email addresses; migrated `owner_1_phone_1` to a partial unique index (`phone: { $type: 'string', $gt: '' }`) so multiple customers without phones never trigger `E11000` errors
- [x] `server/models/Reminder.js` — Mongoose schema (`owner`, `customer`, `transaction`, `amount`, `dueDate`, `scheduledAt`, `message`, `reminderType`, `status`, `channel`, `deliveryStatus`, `sentAt`, `completedAt`, `cancelledAt`, `failureReason`, `autoResolvedReason`, `timestamps`) with indexes on `{ owner, status, scheduledAt }`, `{ owner, customer, status }`, and `{ owner, dueDate }`
- [x] `server/models/Notification.js` — Mongoose schema (`owner`, `customer`, `reminder`, `transaction`, `type`, `title`, `description`, `isRead`, `readAt`, `dedupeKey`, `timestamps`) with partial unique index on `{ owner, dedupeKey }` to prevent duplicate alerts
- [x] `server/services/reminderService.js` — IST (`Asia/Kolkata`) time & date boundaries, dynamic balance checks, automatic overdue detection, zero-balance auto-completion (`balance_settled`), and Good Morning / Good Noon / Good Evening summaries
- [x] `server/services/notificationService.js` — Deduped notifications, payment received & reminder completed alerts, English & Hindi templates, safe `wa.me/91` link generation, and channel preparation without faking SMS/Email delivery
- [x] `server/middleware/rateLimiter.js` — Per-user sliding-window rate limiter on reminder & notification write endpoints
- [x] `server/controllers/reminderController.js` & `server/routes/reminders.js` — Full reminder CRUD, `/dashboard-summary`, `/templates`, `/customer/:customerId`, `/complete`, `/cancel`, `/prepare-send` with JWT ownership verification and duplicate reminder prevention (`409`)
- [x] `server/controllers/notificationController.js` & `server/routes/notifications.js` — Notification listing, mark read, and mark all read under JWT protection
- [x] `server/controllers/transactionController.js` & `server/controllers/customerController.js` — Payment notifications, automatic reminder reconciliation after balance changes, and cascade cleanup on customer delete

**Frontend (`client/`):**
- [x] `client/src/utils/validators.js` & `client/src/utils/reminders.js` — `normalizeIndianPhone` (`+91` prefix support), optional phone/email validation, `validateReminderForm`, English/Hindi templates, IST date/time formatters
- [x] `client/src/services/reminderService.js` & `client/src/services/notificationService.js` — API wrappers
- [x] `client/src/components/reminders/ReminderFormModal.jsx` — Searchable customer picker, live contact availability & outstanding balance display, auto-suggested amount, channel availability guards, templates, and message preview
- [x] `client/src/components/reminders/ReminderDetailModal.jsx` — Full details, editable message preview before opening WhatsApp, Mark Completed, Cancel, Edit, Delete
- [x] `client/src/components/notifications/NotificationBell.jsx` — Navbar bell icon with unread count badge, dropdown center, Mark read / Mark all read
- [x] `client/src/pages/RemindersPage.jsx` — Dedicated Smart Reminder Dashboard (`/reminders`) with 5 summary cards, Today/Upcoming/Overdue/Completed/Cancelled/All sections, search, filters, sorting, and pagination
- [x] `client/src/pages/NotificationsPage.jsx` — Dedicated Notification Center (`/notifications`) with unread filter, type filter, and history
- [x] `client/src/pages/CustomerProfilePage.jsx` — Dedicated Customer Reminders section, Create/Edit/Cancel/Complete reminder actions, and disabled Call/WhatsApp/Email guards when contact details are missing
- [x] `client/src/pages/DashboardPage.jsx` — IST Good Morning / Good Noon / Good Evening contextual summary banner, real Reminder KPIs, Recent Reminder Activity, Create Reminder quick action, and safe WhatsApp guards
- [x] `client/src/layouts/DashboardLayout.jsx` & `client/src/App.jsx` — Enabled `/reminders` navigation, `/notifications` route, and top navbar `NotificationBell`

**Verification (Day 7):**
- [x] 14 live Day 7 API integration test groups passed against MongoDB Atlas
- [x] 10 live Day 6 Transaction API regression tests & 14 live Day 5 Customer API regression tests passed
- [x] Client ESLint (0 errors, 0 warnings across Day 5–7 files) & Vite production build passed (`2302` modules)

---

## ✅ Completed (Day 6 — Transaction & Credit Management)

**Backend (`server/`):**
- [x] `server/models/Transaction.js` — Schema with `customer` (ref `Customer`), `owner` (ref `User`), `type` (`credit`, `payment`, `purchase`, `adjustment`), `amount` (> 0 finite number), `description`, `transactionDate`, `paymentMethod` (`cash`, `upi`, `bank_transfer`, `card`, `cheque`, `other`), `notes`, `timestamps`; indexes on `{ owner, transactionDate, createdAt }`, `{ owner, customer, transactionDate }`, and `{ owner, type }`
- [x] `server/controllers/transactionController.js` — Full CRUD + `/customer/:customerId` + `/summary` with JWT owner verification, customer ownership checks, pagination, search (description/notes + customer name/phone), type/customer/paymentMethod/date filters, sorting, and live MongoDB balance calculation (`Outstanding Balance = Total Credit - Total Payments`)
- [x] `server/routes/transactions.js` & `server/app.js` — Protected `/api/transactions` routes mounted
- [x] `server/controllers/customerController.js` — Dynamically attaches live computed `totalCredit`, `totalPayments`, `outstandingBalance`, and `transactionCount` to customer responses; cascade-deletes customer transactions when deleting a customer

**Frontend (`client/`):**
- [x] `client/src/services/transactionService.js` — Wrapper for all 7 transaction endpoints
- [x] `client/src/utils/transactions.js` & `client/src/utils/validators.js` — INR formatter, transaction type/payment method metadata, balance status badge (`owes` / `settled` / `advance`), and `validateTransactionForm`
- [x] `client/src/components/transactions/TransactionFormModal.jsx` — Reusable Add/Edit transaction modal supporting pre-selected customer/type
- [x] `client/src/components/transactions/ConfirmDeleteTransactionModal.jsx` — Delete confirmation modal
- [x] `client/src/pages/TransactionsPage.jsx` — Complete Transactions & Credit Ledger page (`/transactions`) with KPI summary cards, customer-wise outstanding balances, search, customer/type/date filters, sort, responsive desktop table + mobile cards, pagination, edit & delete modals
- [x] `client/src/pages/CustomerProfilePage.jsx` — Live Account Summary (Total Credit, Total Payments, Outstanding Balance), Latest Transaction card, Add Credit & Receive Payment buttons, and paginated/filterable Transaction History
- [x] `client/src/pages/CustomersPage.jsx` — Displays live customer-wise outstanding balance badges
- [x] `client/src/pages/DashboardPage.jsx` — Live Total Customers, Total Outstanding Credit, Total Payments Received, Total Credit Given, Recent Transactions card, and live balances in Recent Customer Ledger
- [x] `client/src/layouts/DashboardLayout.jsx` & `client/src/App.jsx` — Enabled `/transactions` sidebar navigation and route

**Verification (Day 6):**
- [x] 10 live Day 6 API integration test groups passed against MongoDB Atlas (unauthorized 401, invalid amount/type/ID 400, cross-user 403, credit/payment/purchase/adjustment create 201, owes/settled/advance balance math, pagination/search/filters, edit/delete balance recalculation + 404, customer cascade delete)
- [x] 14 live Day 5 Customer API regression tests passed
- [x] Client ESLint (0 errors, 0 warnings on all Day 5 & Day 6 files) & Vite production build passed (`2294` modules)

---

## ✅ Completed (Day 5 — Customer Management)

**Backend (`server/`):**
- [x] `server/models/Customer.js` — Added `{ owner: 1, createdAt: -1 }` index alongside existing `{ owner: 1, phone: 1 }` unique compound index; schema includes `owner`, `name`, `phone`, `email`, `address`, `notes`, `timestamps`
- [x] `server/controllers/customerController.js` — Upgraded `GET /api/customers` with server-side pagination (`page`, `limit`, `total`, `totalPages`), filtering (`filter`: `all`, `with_email`, `missing_email`, `with_address`, `with_notes`; `dateRange`: `all`, `today`, `7d`, `30d`), sorting (`newest`, `oldest`, `name_asc`, `name_desc`), owner-wide `stats`, and backwards-compatible unpaginated mode for Dashboard
- [x] `server/controllers/customerController.js` — Fixed unescaped regex crash in search, added `checkDB` 503 guard, strict string/field validation (`parseCustomerInput`), and `owner` included in `customerPayload`
- [x] `server/routes/customers.js` — All 5 CRUD endpoints protected by JWT `protect` middleware

**Frontend (`client/`):**
- [x] `client/src/services/customerService.js` — Supports query object params (`search`, `filter`, `dateRange`, `sort`, `page`, `limit`) as well as legacy string search
- [x] `client/src/utils/validators.js` — Added `validateCustomerForm` matching backend constraints
- [x] `client/src/components/customers/CustomerFormModal.jsx` — Reusable Add/Edit Customer modal with `+91` digit-only phone formatting, character counter on notes, Escape/backdrop close, and validation
- [x] `client/src/components/customers/ConfirmDeleteModal.jsx` — Reusable delete confirmation modal with loading state
- [x] `client/src/pages/CustomersPage.jsx` — Complete Day 5 SaaS UI aligned with KhataAI stone/emerald design system: 4 live summary stat cards, debounced search, contact/date filters, sorting, responsive desktop table + mobile card list, inline View/Edit/Delete actions, pagination bar with page size selector, and router-state toast handling
- [x] `client/src/pages/CustomerProfilePage.jsx` — Full customer details (including `owner` ID & `createdAt`), quick Call/WhatsApp/Email actions, Edit Customer modal, Delete confirmation, and Account Summary / Transaction History placeholders

**Verification (Day 5):**
- [x] 14 live integration tests against MongoDB Atlas passed (health, auth 401, create/duplicate 409, cross-owner isolation 403, regex-safe search, filters, dateRange, sort, pagination, update, delete + 404)
- [x] Client ESLint (0 errors, 0 warnings on Day 5 files) & Vite production build passed (`2289` modules)
- [x] Frontend validator unit checks & offline server health/auth checks passed

---

## ✅ Completed (Day 4 — Customer Management Initial Prototype)

**Backend:**
- [x] `server/models/Customer.js` — schema: owner ref, name, phone, email, address, notes, timestamps. Compound unique index on (owner + phone)
- [x] `server/controllers/customerController.js` — createCustomer, getCustomers (with search), getCustomerById, updateCustomer, deleteCustomer. Owner always from JWT, never body.
- [x] `server/routes/customers.js` — all 5 routes under `protect` middleware
- [x] `server/app.js` — mounted `/api/customers`

**Frontend:**
- [x] `client/src/services/customerService.js` — API wrapper for all 5 endpoints
- [x] `client/src/pages/CustomersPage.jsx` — customer grid with search, add/edit modal, toast notifications
- [x] `client/src/pages/CustomerProfilePage.jsx` — profile card, account summary, transaction history placeholder, delete with confirmation dialog
- [x] `client/src/layouts/DashboardLayout.jsx` — updated: active state per route, Customers nav item navigates to /customers
- [x] `client/src/pages/DashboardPage.jsx` — updated: live customer count from API, Add Customer quick action is live
- [x] `client/src/App.jsx` — added /customers and /customers/:id routes
- [x] `client/src/components/ui/Toast.jsx` — reusable success/error toast component

**All 27 API tests passed:**
- Create, duplicate, missing fields, list, search, get by ID, update, auth protection (401), cross-user isolation (403), invalid ObjectId (400), delete, post-delete 404

---

## ✅ Completed (Day 3 — Frontend & Backend Integration / UI Redesign)

**UI Redesign (Day 3 update):**
- [x] `src/index.css` — Inter font, design token CSS variables, professional scrollbar
- [x] `src/pages/LoginPage.jsx` — Two-column desktop layout: brand panel (left) + form (right), show/hide password, forgot-password placeholder
- [x] `src/pages/RegisterPage.jsx` — Full-width form with confirm password field, real-time password strength bar
- [x] `src/layouts/DashboardLayout.jsx` — Fixed sidebar (desktop), collapsible (mobile), top navbar with breadcrumb, bell notification, user avatar
- [x] `src/pages/DashboardPage.jsx` — Greeting header, 4-stat grid, recent activity with empty state, quick actions panel, AI assistant promo card
- [x] `src/components/ui/InputField.jsx` — Reusable labeled input with error state
- [x] `src/utils/validators.js` — Added confirm password validation and password strength scorer
- [x] Build: 2283 modules, 0 warnings, 0 errors

**All existing auth wiring preserved:**
- AuthContext, authService, api.js, ProtectedRoute — untouched
- All routes (/login, /register, /dashboard) — preserved
- JWT flow, localStorage token, /auth/me re-validation — preserved

---

## ✅ Completed (Day 2 — User Authentication)

- [x] `client/src/context/AuthContext.jsx` — global auth state, token persistence, login/logout/register actions
- [x] `client/src/services/authService.js` — thin wrapper for register, login, getMe API calls
- [x] `client/src/utils/validators.js` — client-side field validation for both forms
- [x] `client/src/components/ProtectedRoute.jsx` — redirects unauthenticated users to /login
- [x] `client/src/pages/LoginPage.jsx` — professional login form with error display and show/hide password
- [x] `client/src/pages/RegisterPage.jsx` — registration form with +91 prefix field, all validations
- [x] `client/src/pages/DashboardPage.jsx` — protected dashboard showing user name, logout, stat cards
- [x] `client/src/App.jsx` — updated with all routes and AuthProvider
- [x] `client/src/main.jsx` — BrowserRouter moved to entry point
- [x] Build passes with 0 errors (2281 modules transformed)

---

## ✅ Completed (Day 2 — User Authentication)

- [x] `server/models/User.js` — Mongoose schema (name, email, phone, password, timestamps)
- [x] `server/utils/generateToken.js` — JWT generation helper (7-day expiry)
- [x] `server/middleware/protect.js` — JWT verification middleware for protected routes
- [x] `server/controllers/authController.js` — register, login, getMe logic
- [x] `server/routes/auth.js` — POST /register, POST /login, GET /me
- [x] `server/app.js` — mounted `/api/auth` route
- [x] `server/config/db.js` — bufferCommands disabled; server starts independently of DB
- [x] `server/server.js` — HTTP server starts immediately; DB connects in parallel
- [x] All endpoints tested and responding with correct HTTP status codes
- [x] Password never returned in any response (`select: false` in schema)
- [x] Duplicate email returns 409; missing fields return 400; bad credentials return 401
- [x] 503 returned gracefully when DB is not connected (instead of hanging timeouts)

**Blocking**: MongoDB Atlas IP whitelist must include your machine's current IP.
See: https://www.mongodb.com/docs/atlas/security-whitelist/

---

## ✅ Completed (Day 1 — Architecture & Environment)

- [x] React + Vite project initialized
- [x] Tailwind CSS v4 configured via `@tailwindcss/vite`
- [x] React Router DOM installed
- [x] Axios configured with interceptors (`src/services/api.js`)
- [x] Lucide React installed
- [x] Client folder structure created (`components`, `pages`, `layouts`, `services`, `context`, `hooks`, `utils`)
- [x] Express server initialized
- [x] MongoDB connection config created (`server/config/db.js`)
- [x] Central error handling middleware created
- [x] `GET /api/health` endpoint working
- [x] CORS configured
- [x] Environment variables configured (`server/.env`, `server/.env.example`)
- [x] Server folder structure created
- [x] Root `.gitignore` created
- [x] README.md created
- [x] AI_INSTRUCTIONS.md created

---

## 🔲 Pending (Future Days)

- [x] User authentication (register, login, JWT flow)
- [x] Customer management (CRUD, search, filters, pagination, responsive UI)
- [x] Dashboard UI (live customer & transaction overview)
- [x] Transaction / credit tracking (CRUD, live balance calculation, profile & dashboard integration)
- [x] Smart Payment Reminder & In-App Notification System (IST Good Morning/Good Noon summaries, overdue detection, WhatsApp prep, English/Hindi templates)
- [x] Financial reports and analytics (daily/monthly trends, revenue & collection analytics, customer performance, PDF/CSV export)
- [x] AI Financial Assistant (rules-based Hindi/English/Hinglish chat, verified financial queries, conversation context, business insights, persistent chat history) — Day 9
- [ ] Automated WhatsApp Business API / SMS / Email provider integration
- [ ] External LLM provider integration (Gemini/Groq) — abstraction is ready (`server/services/assistant/provider.js`), disabled by default
- [ ] AI voice assistant integration

---

## Current Folder Structure

```
khataai/
├── client/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── layouts/
│       ├── services/
│       │   └── api.js
│       ├── context/
│       ├── hooks/
│       ├── utils/
│       └── assets/
├── server/
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   ├── middleware/
│   │   └── errorHandler.js
│   ├── models/
│   ├── routes/
│   │   └── health.js
│   ├── services/
│   ├── utils/
│   ├── app.js
│   └── server.js
├── README.md
├── PROJECT_STATUS.md
├── AI_INSTRUCTIONS.md
└── .gitignore
```

---

## ⚠️ Environment & Notes

- `server/.env` is configured with `PORT=5000`, `MONGODB_URI` (MongoDB Atlas `mongodb+srv`), `JWT_SECRET`, and `CLIENT_URL=http://localhost:5173`. (Earlier Day 1 notes stating `MONGODB_URI` was empty were outdated and have been resolved.)
- Ensure your current IP is allowlisted in MongoDB Atlas Network Access if connecting from a new network.
- SMS and Email providers are not yet connected: KhataAI prepares templates and marks `deliveryStatus` honestly without pretending external messages were delivered.
- Future features (AI Voice Input bar, Cash Flow Forecasting chart, Payments/Settings nav items) remain UI placeholders for upcoming days.
