import { formatINR } from './transactions.js';

export const REMINDER_TYPE_OPTIONS = [
  { value: 'payment_reminder', label: 'Payment Reminder' },
  { value: 'overdue_reminder', label: 'Overdue Reminder' },
  { value: 'follow_up', label: 'Follow-Up' },
];

export const REMINDER_TYPE_MAP = Object.fromEntries(
  REMINDER_TYPE_OPTIONS.map((o) => [o.value, o.label])
);

export const REMINDER_CHANNEL_OPTIONS = [
  { value: 'in_app', label: 'In-App Reminder' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'sms', label: 'SMS (Template)' },
  { value: 'email', label: 'Email (Template)' },
];

export const REMINDER_CHANNEL_MAP = Object.fromEntries(
  REMINDER_CHANNEL_OPTIONS.map((o) => [o.value, o.label])
);

export const REMINDER_STATUS_META = {
  pending: { label: 'Pending', bg: '#FEF9EE', color: '#B45309', border: '#FDE68A' },
  scheduled: { label: 'Scheduled', bg: '#EEF2FF', color: '#3730A3', border: '#C7D2FE' },
  sent: { label: 'Sent', bg: '#ECFDF5', color: '#047857', border: '#A7F3D0' },
  completed: { label: 'Completed', bg: '#ECFDF5', color: '#065F46', border: '#6EE7B7' },
  cancelled: { label: 'Cancelled', bg: '#F5F5F4', color: '#78716C', border: '#E7E5E4' },
  failed: { label: 'Failed', bg: '#FEF2F2', color: '#DC2626', border: '#FECACA' },
};

export const REMINDER_TEMPLATES = [
  {
    id: 'english',
    label: 'English Template',
    body: 'Hello {customerName}, this is a friendly reminder regarding your pending payment of ₹{amount}. Please let us know when we can expect the payment. Thank you!',
  },
  {
    id: 'hindi',
    label: 'Hindi Template (नमस्ते)',
    body: 'नमस्ते {customerName}, आपके ₹{amount} के बकाया भुगतान के संबंध में यह एक विनम्र रिमाइंडर है। कृपया भुगतान की संभावित तारीख बताएं। धन्यवाद!',
  },
];

export function interpolateReminderTemplate(template, { customerName, amount }) {
  const numericAmount = Number(amount) || 0;
  const formatted = numericAmount.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(numericAmount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return String(template || REMINDER_TEMPLATES[0].body)
    .replace(/\{customerName\}/g, customerName || 'Customer')
    .replace(/\{amount\}/g, formatted);
}

export function buildSafeWhatsAppUrl(phone, message) {
  const trimmed = String(phone || '').trim();
  if (!/^[6-9]\d{9}$/.test(trimmed)) return null;
  return `https://wa.me/91${trimmed}?text=${encodeURIComponent(message || '')}`;
}

export function formatISTDateTime(dateVal) {
  if (!dateVal) return '—';
  return new Date(dateVal).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatISTDate(dateVal) {
  if (!dateVal) return '—';
  return new Date(dateVal).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function toISTDateInput(dateVal = new Date()) {
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
  return parts;
}

export function toISTTimeInput(dateVal = new Date()) {
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '09:00';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function formatRemainingText(reminder) {
  return formatINR(reminder?.effectiveReminderAmount ?? reminder?.amount ?? 0);
}
