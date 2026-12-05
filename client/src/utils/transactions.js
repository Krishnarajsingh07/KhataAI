export const TRANSACTION_TYPE_OPTIONS = [
  {
    value: 'credit',
    label: 'Credit (Udhaar)',
    shortLabel: 'Credit',
    helper: 'Increases customer outstanding balance',
    badgeBg: '#FFF7ED',
    badgeText: '#C2410C',
    badgeBorder: '#FED7AA',
    amountPrefix: '+',
  },
  {
    value: 'payment',
    label: 'Payment Received',
    shortLabel: 'Payment',
    helper: 'Reduces customer outstanding balance',
    badgeBg: '#ECFDF5',
    badgeText: '#047857',
    badgeBorder: '#A7F3D0',
    amountPrefix: '-',
  },
  {
    value: 'purchase',
    label: 'Purchase',
    shortLabel: 'Purchase',
    helper: 'Recorded in ledger history',
    badgeBg: '#EEF2FF',
    badgeText: '#3730A3',
    badgeBorder: '#C7D2FE',
    amountPrefix: '',
  },
  {
    value: 'adjustment',
    label: 'Other Adjustment',
    shortLabel: 'Adjustment',
    helper: 'Manual ledger note / adjustment',
    badgeBg: '#F5F5F4',
    badgeText: '#57534E',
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

export function getBalanceBadge(balance) {
  const num = Number(balance) || 0;
  if (num > 0) {
    return {
      status: 'owes',
      label: `Owes ${formatINR(num)}`,
      shortLabel: formatINR(num),
      bg: '#FFF7ED',
      color: '#C2410C',
      border: '#FED7AA',
    };
  }
  if (num < 0) {
    return {
      status: 'advance',
      label: `Advance ${formatINR(Math.abs(num))}`,
      shortLabel: `-${formatINR(Math.abs(num))}`,
      bg: '#ECFDF5',
      color: '#047857',
      border: '#A7F3D0',
    };
  }
  return {
    status: 'settled',
    label: 'Settled (₹0)',
    shortLabel: '₹0',
    bg: '#F5F5F4',
    color: '#57534E',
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
