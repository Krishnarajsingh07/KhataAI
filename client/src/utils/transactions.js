export const TRANSACTION_TYPE_OPTIONS = [
  {
    value: 'credit',
    label: 'Credit (Udhaar)',
    shortLabel: 'Credit',
    helper: 'Increases customer outstanding balance',
    badgeBg:     'var(--token-warning-soft)',
    badgeText:   'var(--token-warning-fg)',
    badgeBorder: 'var(--token-warning-soft)',
    amountPrefix: '+',
  },
  {
    value: 'payment',
    label: 'Payment Received',
    shortLabel: 'Payment',
    helper: 'Reduces customer outstanding balance',
    badgeBg:     'var(--token-success-soft)',
    badgeText:   'var(--token-success-fg)',
    badgeBorder: 'var(--token-success-soft)',
    amountPrefix: '-',
  },
  {
    value: 'purchase',
    label: 'Purchase',
    shortLabel: 'Purchase',
    helper: 'Recorded in ledger history',
    badgeBg:     'var(--token-info-soft)',
    badgeText:   'var(--token-info-fg)',
    badgeBorder: 'var(--token-info-soft)',
    amountPrefix: '',
  },
  {
    value: 'adjustment',
    label: 'Other Adjustment',
    shortLabel: 'Adjustment',
    helper: 'Manual ledger note / adjustment',
    badgeBg:     '#F5F5F4',
    badgeText:   '#57534E',
    badgeBorder: '#E7E5E4',
    amountPrefix: '',
  },
];

export const TRANSACTION_TYPE_MAP = Object.fromEntries(
  TRANSACTION_TYPE_OPTIONS.map((item) => [item.value, item])
);

export const PAYMENT_METHOD_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'card', label: 'Card' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
];

export const PAYMENT_METHOD_MAP = Object.fromEntries(
  PAYMENT_METHOD_OPTIONS.map((item) => [item.value, item.label])
);

export function formatINR(amount) {
  const num = Number(amount) || 0;
  const abs = Math.abs(num);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(abs) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${num < 0 ? '-' : ''}₹${formatted}`;
}

/**
 * formatCurrency — always shows 2 decimal places, using Intl.NumberFormat
 * with the Indian grouping system (en-IN). Use this for financial totals
 * where the spec requires ₹1,23,456.00 format.
 *
 * @param {number|string} amount
 * @returns {string}  e.g. "₹1,23,456.00" or "-₹500.00"
 */
export function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function getBalanceBadge(balance) {
  const num = Number(balance) || 0;
  if (num > 0) {
    return {
      status: 'owes',
      label: `Owes ${formatINR(num)}`,
      shortLabel: formatINR(num),
      bg:     'var(--token-warning-soft)',
      color:  'var(--token-warning-fg)',
      border: 'var(--token-warning-soft)',
    };
  }
  if (num < 0) {
    return {
      status: 'advance',
      label: `Advance ${formatINR(Math.abs(num))}`,
      shortLabel: `-${formatINR(Math.abs(num))}`,
      bg:     'var(--token-success-soft)',
      color:  'var(--token-success-fg)',
      border: 'var(--token-success-soft)',
    };
  }
  return {
    status: 'settled',
    label: 'Settled (₹0)',
    shortLabel: '₹0',
    bg:     '#F5F5F4',
    color:  '#57534E',
    border: '#E7E5E4',
  };
}

export function toDateInputValue(dateVal) {
  const d = dateVal ? new Date(dateVal) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
