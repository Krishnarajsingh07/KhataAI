/**
 * Day 9 — Multilingual Natural Language Understanding.
 *
 * Deterministic (rules-based) intent detection that supports Hindi, English
 * and Hinglish. It deliberately does NOT rely on exact string equality:
 *   1. text is normalized (case, punctuation, spacing, apostrophes)
 *   2. language is detected (Devanagari → hi, romanized-Hindi markers → hinglish)
 *   3. a range/period and a customer reference are extracted
 *   4. intent is chosen from ordered rules built on word-sets / regex aliases
 *
 * This module is pure (no DB / no I/O) so it is trivially unit-testable and can
 * never reach MongoDB — the assistant service passes it already-verified data.
 */

const INTENTS = {
  GREETING: 'greeting',
  HELP: 'help',
  CUSTOMER_BALANCE: 'customer_balance',
  CUSTOMER_LAST_PAYMENT: 'customer_last_payment',
  CUSTOMER_HISTORY: 'customer_transaction_history',
  TOTAL_CREDIT: 'total_credit',
  TOTAL_PAYMENTS: 'total_payments',
  TOTAL_OUTSTANDING: 'total_outstanding',
  TODAY_COLLECTION: 'today_collection',
  MONTHLY_COLLECTION: 'monthly_collection',
  LAST7_COLLECTION: 'last_7_days_collection',
  HIGHEST_OUTSTANDING: 'highest_outstanding_customer',
  ZERO_BALANCE: 'zero_balance_customers',
  PENDING_PAYMENTS: 'pending_payments',
  MONTHLY_CREDIT: 'monthly_credit',
  COLLECTION_PERCENTAGE: 'collection_percentage',
  PERIOD_COMPARISON: 'period_comparison',
  INSIGHTS: 'insights',
  UNKNOWN: 'unknown',
  AMBIGUOUS_CUSTOMER: 'ambiguous_customer',
};

const DEVANAGARI_RE = /[\u0900-\u097F]/;

/**
 * Minimal Devanagari → Latin transliteration. Customer names are usually stored
 * in Latin script, so a Hindi question such as "राहुल का बैलेंस?" must still
 * resolve the "Rahul" customer. Applied only when matching customer names, and
 * it is a no-op for Latin input (so English/Hinglish behaviour is unchanged).
 */
const TRANSLIT_MAP = {
  'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai',
  'ओ': 'o', 'औ': 'au', 'ऍ': 'e', 'ऑ': 'o',
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng', 'च': 'ch', 'छ': 'chh', 'ज': 'j',
  'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th',
  'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y',
  'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f', 'य़': 'y',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai',
  'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', 'ः': 'h', '़': '', '्': '',
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

const transliterate = (text) =>
  String(text || '')
    .replace(/[\u0900-\u097F]/g, (ch) => (ch in TRANSLIT_MAP ? TRANSLIT_MAP[ch] : ''))
    .replace(/\s+/g, ' ')
    .trim();

const HINGLISH_MARKERS = new Set([
  'aaj', 'kal', 'kitna', 'kitne', 'kitni', 'kya', 'kaun', 'kis', 'kab', 'kaise',
  'hai', 'hain', 'ho', 'mera', 'meri', 'mere', 'mujhe', 'sabse', 'jyada', 'zyada',
  'jada', 'udhar', 'udhaar', 'baki', 'baaki', 'bakaya', 'paisa', 'paise', 'aaya',
  'aya', 'diya', 'mila', 'batao', 'bata', 'pichle', 'pichla', 'mahine', 'mahina',
  'din', 'hafte', 'hisaab', 'vasooli', 'usne', 'uska', 'uski', 'unka', 'unki',
  'ka', 'ki', 'ke', 'par', 'pe', 'aur', 'bhai', 'dijiye', 'chahiye', 'total',
]);

const RANGE_LABELS = {
  today: 'today',
  last7: 'last 7 days',
  month: 'this month',
  lastMonth: 'last month',
  year: 'this year',
};

/** Common words that must never be treated as a customer name. */
const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'to', 'of', 'for',
  'and', 'or', 'in', 'on', 'at', 'by', 'with', 'my', 'me', 'i', 'you', 'your',
  'he', 'she', 'it', 'they', 'them', 'their', 'his', 'her', 'us', 'we', 'this',
  'that', 'these', 'those', 'how', 'what', 'when', 'which', 'who', 'whom', 'why',
  'much', 'many', 'does', 'do', 'did', 'show', 'tell', 'give', 'get', 'please',
  'ka', 'ki', 'ke', 'kaa', 'hai', 'hain', 'ha', 'kya', 'kitna', 'kitne', 'kitni',
  'mujhe', 'mera', 'meri', 'mere', 'batao', 'bata', 'dijiye', 'sabse', 'jyada',
  'zyada', 'jada', 'udhar', 'udhaar', 'balance', 'outstanding', 'due', 'payment',
  'payments', 'collection', 'collections', 'credit', 'pending', 'zero', 'total',
  'last', 'pichle', 'pichla', 'aaj', 'today', 'todays', 'month', 'mahine',
  'mahina', 'din', 'day', 'days', 'week', 'hafte', 'history', 'ledger',
  'transaction', 'transactions', 'hisaab', 'abhi', 'now', 'par', 'pe', 'se',
  'me', 'report', 'summary', 'insight', 'insights', 'compare', 'comparison',
  'percentage', 'percent', 'rate', 'कुल',
]);

// ─── Normalization & language ───────────────────────────────────────────────

const normalize = (text) =>
  String(text == null ? '' : text)
    .toLowerCase()
    .replace(/[’‘`]/g, '')
    // Keep Unicode marks (\p{M}) so Devanagari matras survive normalisation.
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const detectLanguage = (rawText, normalized) => {
  if (DEVANAGARI_RE.test(String(rawText || ''))) return 'hi';
  const tokens = String(normalized || '').split(' ').filter(Boolean);
  const hits = tokens.filter((t) => HINGLISH_MARKERS.has(t)).length;
  return hits > 0 ? 'hinglish' : 'en';
};

// ─── Range / period extraction ──────────────────────────────────────────────

const RANGE_RULES = [
  {
    key: 'lastMonth',
    tests: [/\bpichh?le\s+mahine\b/, /\blast\s+month\b/, /\bprevious\s+month\b/, /पिछले\s*महीने/],
  },
  {
    key: 'last7',
    tests: [
      /\b(pichh?le|last|recent|past)\s+(7|seven)\b/,
      /\b7\s*(din|days?|दिन)\b/,
      /\bseven\s+days?\b/,
      /\blast\s+week\b/,
      /\bpast\s+week\b/,
      /\bweek\b/,
      /\bhafte\b/,
      /सप्ताह/,
      /हफ्ते/,
    ],
  },
  {
    key: 'today',
    tests: [/\baaj\b/, /\baj\b/, /\btoday\b/, /\btodays\b/, /आज/],
  },
  {
    key: 'month',
    tests: [
      /\bis\s+mahine\b/,
      /\bthis\s+month\b/,
      /\bcurrent\s+month\b/,
      /इस\s*महीने/,
      /\bmahine\b/,
      /\bmahina\b/,
      /\bmonth\b/,
      /महीने/,
    ],
  },
  {
    key: 'year',
    tests: [/\bis\s+saal\b/, /\bthis\s+year\b/, /इस\s*साल/],
  },
];

/** Returns { key, label } — key is '' when no explicit period is mentioned. */
const detectRange = (normalized) => {
  const t = String(normalized || '');
  for (const rule of RANGE_RULES) {
    if (rule.tests.some((rx) => rx.test(t))) {
      return { key: rule.key, label: RANGE_LABELS[rule.key] || rule.key };
    }
  }
  return { key: '', label: '' };
};

// ─── Customer-name extraction ───────────────────────────────────────────────

/**
 * Matches the free-text question against the owner's real customers.
 * Returns:
 *   { status: 'ok', customer }
 *   { status: 'ambiguous', candidates: [...] }
 *   { status: 'none' }
 */
const extractCustomer = (normalized, customers = []) => {
  // Transliterate any Devanagari so a Hindi question can still match a
  // Latin-script customer name (no-op for English/Hinglish input).
  const t = transliterate(normalized);
  if (!t || !Array.isArray(customers) || customers.length === 0) return { status: 'none' };

  // 1) Whole-name substring (handles apostrophe-s: "rahuls" contains "rahul").
  const phraseMatches = [];
  for (const c of customers) {
    const name = normalize(c.name);
    if (name && name.length >= 2 && t.includes(name)) {
      phraseMatches.push({ c, score: 1000 + name.length });
    }
  }
  if (phraseMatches.length === 1) return { status: 'ok', customer: phraseMatches[0].c };
  if (phraseMatches.length > 1) {
    const top = phraseMatches.sort((a, b) => b.score - a.score)[0];
    const ties = phraseMatches.filter((m) => m.score === top.score);
    if (ties.length === 1) return { status: 'ok', customer: ties[0].c };
    return { status: 'ambiguous', candidates: ties.map((m) => m.c) };
  }

  // 2) Token overlap for partial / shortened references.
  const textTokens = t.split(' ').filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
  if (textTokens.length === 0) return { status: 'none' };

  const scored = [];
  for (const c of customers) {
    const nameTokens = normalize(c.name).split(' ').filter((tok) => tok.length >= 2);
    if (nameTokens.length === 0) continue;
    const present = nameTokens.filter((nt) => textTokens.includes(nt));
    if (present.length === 0) continue;

    const allPresent = present.length === nameTokens.length;
    const longest = Math.max(...present.map((tok) => tok.length));
    if (allPresent) {
      scored.push({ c, score: 500 + nameTokens.join('').length });
    } else if (longest >= 4) {
      scored.push({ c, score: longest * 10 });
    }
  }

  if (scored.length === 0) return { status: 'none' };
  scored.sort((a, b) => b.score - a.score);
  const topScore = scored[0].score;
  const ties = scored.filter((s) => s.score === topScore);
  if (ties.length > 1) return { status: 'ambiguous', candidates: ties.map((s) => s.c) };
  return { status: 'ok', customer: scored[0].c };
};

const CONTEXT_PRONOUNS =
  /\b(aur|and|also|usne|uska|uski|uske|unka|unki|unke|wo|woh|he|she|him|his|her|them|their|इसका|उसका|उसने|उनका|और)\b/;
const isFollowUp = (normalized) => CONTEXT_PRONOUNS.test(String(normalized || ''));

// ─── Intent detection ───────────────────────────────────────────────────────

/**
 * @param {object} ctx
 * @param {string} ctx.normalized           normalized question text
 * @param {object|null} ctx.customer         resolved customer (or context one)
 * @param {boolean} ctx.hasCustomer
 * @param {{key:string}} ctx.range
 * @returns {string} one of INTENTS.*
 */
const detectIntent = (ctx) => {
  const t = String(ctx.normalized || '');
  const range = (ctx.range && ctx.range.key) || '';
  const hasCustomer = Boolean(ctx.hasCustomer);

  const has = (...pats) =>
    pats.some((p) => (p instanceof RegExp ? p.test(t) : t.includes(p)));

  const isCollection = has(
    /\bcollections?\b/, /\bpayments?\b/, /\breceived\b/, /\brecovery\b/, /\bmila\b/,
    /\bpais[ae]\b/, /\baaya\b/, /\baya\b/, /कलेक्शन/, /वसूली/, /भुगतान/, /मिला/, /पैसा/, /आया/
  );
  const isCredit = has(/\bcredit\b/, /\bdiya\b/, /\bदिया\b/, /उधार/);

  // 1. Help / capabilities
  if (
    has(/\bhelp\b/, /\bmadad\b/, /सहायता/, /\bwhat can you do\b/, /\bkya kar sakte\b/,
      /\bcommands?\b/, /\bexamples?\b/, /\bcapabilities\b/, /\bhow to use\b/, /\bkya kya\b/)
  ) {
    return INTENTS.HELP;
  }

  // 2. Greeting (short, nothing else)
  if (
    t.split(' ').length <= 3 &&
    /^(hi+|hey|hello|namaste|namaskar|salaam|salam|नमस्ते|नमस्कार|good (morning|evening|afternoon))\b/.test(t)
  ) {
    return INTENTS.GREETING;
  }

  // 3. Customer-scoped intents (need a customer reference)
  if (hasCustomer) {
    if (
      has(/\blast\s+payment/, /\baakhri\s+payment/, /\bpichla\s+bhugtan/, /पिछला\s*भुगतान/,
        /\blast\s+paid\b/, /\bpayment\s+kab\b/, /\blast\s+payment\s+date\b/,
        /\blast\s+time\b/) ||
      (has(/\bkab\b/, /कब/) && has(/\bpayments?\b/, /\bpaid\b/, /\bdiya\b/, /\bbhugtan\b/, /भुगतान/))
    ) {
      return INTENTS.CUSTOMER_LAST_PAYMENT;
    }
    if (
      has(/\bhistory\b/, /\bledger\b/, /\blen\s*den\b/, /लेनदेन/, /\ball\s+transactions?\b/,
        /\btransactions?\b/, /\bstatement\b/, /\bkhat[ae]\b/, /\bhisaab\b/, /इतिहास/, /हिसाब/,
        /\bactivity\b/, /\brecord\b/)
    ) {
      return INTENTS.CUSTOMER_HISTORY;
    }
  }

  // 4. Zero-balance customers
  if (
    has(/\bzero\s+balance\b/, /\b0\s*balance\b/, /\bno\s+balance\b/, /\bzero\s+outstanding\b/,
      /\bno\s+outstanding\b/, /\bsettled\b/, /\bfully\s+paid\b/, /\bclear\s+balance\b/,
      /शून्य/, /\bbalance\s+zero\b/, /\bno\s+dues?\b/, /\bclearance\b/)
  ) {
    return INTENTS.ZERO_BALANCE;
  }

  // 5. Highest outstanding customer
  if (
    has(/\bhighest\s+outstanding\b/, /\bmost\s+outstanding\b/, /\bmax(imum)?\s+outstanding\b/,
      /\bhighest\s+due\b/, /\bwho\s+owes\s+the\s+most\b/, /\btop\s+customer\b/,
      /\bsabse\s+jy?a?da\b/, /\bkis\s+customer\s+par\b/, /\bkis\s+par\s+sabse\b/,
      /सबसे\s*ज्यादा/, /सबसे\s*अधिक/, /\bbiggest\s+outstanding\b/)
  ) {
    return INTENTS.HIGHEST_OUTSTANDING;
  }

  // 6. Period comparison
  if (
    has(/\bcompare\b/, /\bcomparison\b/, /\bcompared\b/, /\bvs\b/, /\bversus\b/,
      /\btulna\b/, /तुलना/, /\bdifference\s+between\b/)
  ) {
    return INTENTS.PERIOD_COMPARISON;
  }

  // 7. Collection percentage / rate
  if (
    has(/\bcollection\s+(percentage|rate)\b/, /\bpercentage\b/, /\bpercent\b/, /प्रतिशत/,
      /\brecovery\s+rate\b/, /\bkitne\s+percent\b/)
  ) {
    return INTENTS.COLLECTION_PERCENTAGE;
  }

  // 8. Pending payments
  if (has(/\bpending\b/, /\bbak?i\s+payment/, /बकाया\s*भुगतान/)) {
    return INTENTS.PENDING_PAYMENTS;
  }

  // 9. Range-based collection / credit
  if (range === 'month' && isCollection) return INTENTS.MONTHLY_COLLECTION;
  if (range === 'last7' && isCollection) return INTENTS.LAST7_COLLECTION;
  if (range === 'today' && isCollection) return INTENTS.TODAY_COLLECTION;
  if (range === 'lastMonth' && isCollection) return INTENTS.PERIOD_COMPARISON;

  if (range === 'month' && isCredit) return INTENTS.MONTHLY_CREDIT;
  if (range === 'last7' && isCredit) return INTENTS.LAST7_COLLECTION;

  // 10. Customer balance is the natural default once a customer is named
  if (hasCustomer) return INTENTS.CUSTOMER_BALANCE;

  // 11. Totals
  if (
    has(/\boutstanding\b/, /\btotal\s+udhar\b/, /\bkul\s+udhar\b/, /\btotal\s+baki\b/,
      /\bkul\s+baki\b/, /कुल\s*बकाया/, /\btotal\s+due\b/, /\boverall\s+outstanding\b/,
      /\bkitna\s+udhar\b/, /\bbalance\b/, /\budhar\b/, /\budhaar\b/, /उधार/, /बकाया/)
  ) {
    return INTENTS.TOTAL_OUTSTANDING;
  }
  if (has(/\btotal\s+credit\b/, /\bkul\s+credit\b/, /कुल\s*उधार/, /\bcredit\s+given\b/, /\btotal\s+udha?ar\s+diya\b/)) {
    return INTENTS.TOTAL_CREDIT;
  }
  if (has(/\btotal\s+payments?\b/, /\btotal\s+received\b/, /कुल\s*भुगतान/, /\btotal\s+paisa\b/)) {
    return INTENTS.TOTAL_PAYMENTS;
  }

  // 12. Business insights
  if (
    has(/\binsights?\b/, /\bsuggest/, /\badvice\b/, /\bsummary\b/, /\boverview\b/,
      /\bbusiness\b/, /\banalysis\b/, /\banaly[sz]e\b/, /\bhow\s+is\s+my\s+business\b/,
      /\bkya\s+chal\s+raha\b/, /\bkaise\s+chal\s+raha\b/, /सलाह/, /व्यापार/, /धंधा/,
      /\breport\s+card\b/)
  ) {
    return INTENTS.INSIGHTS;
  }

  // 13. A stated period with no other signal defaults to that period's collection
  //     e.g. "Pichle 7 din ka hisaab batao." / "Aaj ka summary"
  if (range === 'last7') return INTENTS.LAST7_COLLECTION;
  if (range === 'today') return INTENTS.TODAY_COLLECTION;

  // 14. Generic collection wording without an explicit period → this month
  if (isCollection) return INTENTS.MONTHLY_COLLECTION;
  if (range === 'month') return INTENTS.MONTHLY_COLLECTION;
  if (isCredit) return INTENTS.TOTAL_CREDIT;

  return INTENTS.UNKNOWN;
};

module.exports = {
  INTENTS,
  RANGE_LABELS,
  isFollowUp,
  normalize,
  detectLanguage,
  detectRange,
  extractCustomer,
  detectIntent,
};
