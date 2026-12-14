const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

/**
 * Normalizes and validates an Indian 10-digit mobile number.
 * Accepts inputs like "9876543210", "+91 9876543210", or "919876543210".
 */
const normalizeIndianPhone = (input, countryCode = '+91') => {
  const cc = String(countryCode || '+91').trim().replace(/\s+/g, '');
  if (cc !== '+91' && cc !== '91') {
    return {
      valid: false,
      message: 'Only Indian mobile numbers (+91) are supported.',
    };
  }

  let cleaned = String(input || '').trim().replace(/[\s()-]/g, '');
  if (!cleaned) {
    return {
      valid: false,
      message: 'Mobile number is required.',
    };
  }

  if (cleaned.startsWith('+91')) {
    cleaned = cleaned.slice(3);
  } else if (cleaned.startsWith('+')) {
    return {
      valid: false,
      message: 'Only Indian mobile numbers (+91) are supported.',
    };
  } else if (cleaned.length === 12 && cleaned.startsWith('91')) {
    cleaned = cleaned.slice(2);
  }

  if (!INDIAN_MOBILE_REGEX.test(cleaned)) {
    return {
      valid: false,
      message: 'Enter a valid 10-digit Indian mobile number.',
    };
  }

  return {
    valid: true,
    phone10: cleaned,
    e164: `+91${cleaned}`,
    msisdn: `91${cleaned}`,
  };
};

module.exports = {
  INDIAN_MOBILE_REGEX,
  normalizeIndianPhone,
};
