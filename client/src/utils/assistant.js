// Day 9 AI Assistant design tokens + helpers.
// Palette per the KhataAI brand brief (kept local so the assistant page can
// adopt it without altering the rest of the application's styling).

export const ASSISTANT_PALETTE = {
  deepEmerald: '#064E3B',
  darkEmerald: '#022C22',
  champagneGold: '#D4AF70',
  warmWhite: '#FAFAF7',
  darkText: '#1F2937',
  muted: '#6B7280',
  line: '#E5E7EB',
  emeraldSoft: '#ECFDF5',
  goldSoft: '#FBF3E4',
  danger: '#DC2626',
};

/** Tone styles for the small financial summary cards under a message. */
export const CARD_TONES = {
  neutral: { bg: '#F8FAFC', border: '#E2E8F0', value: '#1F2937' },
  good: { bg: '#ECFDF5', border: '#A7F3D0', value: '#047857' },
  warn: { bg: '#FFFBEB', border: '#FDE68A', value: '#B45309' },
  danger: { bg: '#FEF2F2', border: '#FECACA', value: '#B91C1C' },
};

export const INSIGHT_TONES = {
  neutral: { bg: '#F8FAFC', border: '#E2E8F0', dot: '#64748B' },
  good: { bg: '#ECFDF5', border: '#A7F3D0', dot: '#047857' },
  warn: { bg: '#FFFBEB', border: '#FDE68A', dot: '#B45309' },
  danger: { bg: '#FEF2F2', border: '#FECACA', dot: '#B91C1C' },
};

// Human-readable labels live in the `assistant` translation namespace; each
// map below links a server code to its translation key so components render
// `t(KEY)` and the label follows the active language (same pattern as the
// analytics `RANGE_PRESETS` / layout `NAV_ITEMS` labelKey maps).
export const INTENT_LABELS = {
  greeting: 'assistant.intent.greeting',
  help: 'assistant.intent.help',
  customer_balance: 'assistant.intent.customer_balance',
  customer_last_payment: 'assistant.intent.customer_last_payment',
  customer_transaction_history: 'assistant.intent.customer_transaction_history',
  total_credit: 'assistant.intent.total_credit',
  total_payments: 'assistant.intent.total_payments',
  total_outstanding: 'assistant.intent.total_outstanding',
  today_collection: 'assistant.intent.today_collection',
  monthly_collection: 'assistant.intent.monthly_collection',
  last_7_days_collection: 'assistant.intent.last_7_days_collection',
  highest_outstanding_customer: 'assistant.intent.highest_outstanding_customer',
  zero_balance_customers: 'assistant.intent.zero_balance_customers',
  pending_payments: 'assistant.intent.pending_payments',
  monthly_credit: 'assistant.intent.monthly_credit',
  collection_percentage: 'assistant.intent.collection_percentage',
  period_comparison: 'assistant.intent.period_comparison',
  insights: 'assistant.intent.insights',
  unknown: 'assistant.intent.unknown',
  ambiguous_customer: 'assistant.intent.ambiguous_customer',
};

/** Maps a detected language code (server `meta.language`) to its translation key. */
export const LANGUAGE_LABELS = {
  en: 'assistant.language.en',
  hi: 'assistant.language.hi',
  hinglish: 'assistant.language.hinglish',
  mr: 'assistant.language.mr',
  gu: 'assistant.language.gu',
};

/** Formats a timestamp in IST (Asia/Kolkata) as e.g. "05 Dec, 3:42 PM". */
export function formatISTTime(value) {
  if (!value) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(value));
  } catch {
    return '';
  }
}

/**
 * Friendly relative label for the conversation list.
 * Human-readable labels are localized via the `assistant` translation
 * namespace; pass the `t` helper from useTranslation().
 */
export function formatRelative(value, t) {
  if (!value) return '';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const tr = typeof t === 'function' ? t : (key) => key;
  const diffMin = Math.floor((Date.now() - then) / 60000);
  if (diffMin < 1) return tr('assistant.relJustNow');
  if (diffMin < 60) return tr('assistant.relMinAgo', { count: diffMin });
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return tr('assistant.relHrAgo', { count: diffHr });
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return tr('assistant.relYesterday');
  if (diffDay < 7) return tr('assistant.relDaysAgo', { count: diffDay });
  return formatISTTime(value);
}
