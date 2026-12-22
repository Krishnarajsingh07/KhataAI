/**
 * UPI payment helpers — no paid account required.
 *
 * Generates UPI deep links (upi://pay), WhatsApp share links (wa.me),
 * and validates UPI IDs. Works entirely client-side so it functions
 * on low-end Android phones with weak internet.
 */

// UPI ID format: username@upi (e.g. ramesh@upi, Kumar@ybl, shop@okhdfcbank)
// Allows letters, numbers, dots, hyphens before the @; domain after @.
const UPI_ID_REGEX = /^[a-zA-Z0-9.\-]{3,}[@][a-zA-Z0-9.\-]{2,}$/;

/**
 * Validate a UPI ID (e.g. name@upi, name@ybl, name@okhdfcbank).
 */
export function validateUpiId(upiId) {
  if (!upiId || typeof upiId !== 'string') return false;
  return UPI_ID_REGEX.test(upiId.trim());
}

/**
 * Build a UPI payment deep link.
 *
 * @param {Object} params
 * @param {string} params.upiId   Receiver UPI ID (e.g. ramesh@upi)
 * @param {string} params.name    Receiver name (merchant name)
 * @param {number|string} params.amount Amount in rupees
 * @param {string} [params.note]  Optional transaction note / transaction ref
 * @param {string} [params.cu='INR'] Currency code
 * @returns {string} e.g. upi://pay?pa=ramesh@upi&pn=Kumar%20Store&am=500&cu=INR&tn=Reminder
 */
export function buildUpiDeepLink({ upiId, name, amount, note, cu = 'INR' }) {
  const params = new URLSearchParams();
  if (upiId) params.set('pa', upiId.trim());
  if (name) params.set('pn', encodeURIComponent(name.trim()));
  if (amount != null && amount !== '') {
    const amt = Number(amount);
    if (!Number.isNaN(amt) && amt > 0) params.set('am', amt.toFixed(2));
  }
  if (note) params.set('tn', encodeURIComponent(note.trim()));
  if (cu) params.set('cu', cu);
  return `upi://pay?${params.toString()}`;
}

/**
 * Build a WhatsApp share link (wa.me) with a pre-filled message.
 *
 * @param {string} phone  Customer phone (10 digits, with or without +91)
 * @param {string} message  Message text to share
 * @returns {string|null} https://wa.me/91XXXXXXXXXX?text=... or null if invalid
 */
export function buildWhatsAppShareUrl(phone, message) {
  const trimmed = String(phone || '').trim().replace(/\s/g, '');
  // Strip leading +91 or 91 if present, keep 10 digits
  const digits = trimmed.replace(/^(\+91|91)/, '');
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return `https://wa.me/91${digits}?text=${encodeURIComponent(message || '')}`;
}

/**
 * Build a reminder message (Hindi/English) with UPI payment link.
 *
 * @param {Object} params
 * @param {string} params.customerName
 * @param {number|string} params.amount
 * @param {string} params.upiLink  UPI deep link
 * @param {string} [params.language='en']  'en' | 'hi' | 'hinglish'
 * @returns {string}
 */
export function buildReminderMessage({ customerName, amount, upiLink, language = 'en' }) {
  const amt = Number(amount) || 0;
  const formattedAmt = amt.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(amt) ? 0 : 2,
    maximumFractionDigits: 2,
  });

  if (language === 'hi') {
    return `नमस्ते ${customerName || 'ग्राहक'}, आपके ₹${formattedAmt} के बकाया भुगतान के लिए कृपया नीचे दिए गए लिंक से UPI द्वारा भुगतान करें: ${upiLink || ''} धन्यवाद!`;
  }
  if (language === 'hinglish') {
    return `Hello ${customerName || 'Customer'}, aapke ₹${formattedAmt} ke bakaya payment ke liye kripya neeche diye gaye UPI link se payment karein: ${upiLink || ''} Dhanyavad!`;
  }
  // English default
  return `Hello ${customerName || 'Customer'}, please pay your pending amount of ₹${formattedAmt} using this UPI link: ${upiLink || ''}. Thank you!`;
}

/**
 * Build a QR code image URL using a free public QR API.
 * Falls back to null if no upiId is provided.
 *
 * @param {string} data  Data to encode (usually the UPI deep link)
 * @param {number} [size=200]
 * @returns {string|null}
 */
export function buildQrCodeUrl(data, size = 200) {
  if (!data) return null;
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(data)}`;
}
