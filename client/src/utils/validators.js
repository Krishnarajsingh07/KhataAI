export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

export const normalizeIndianPhone = (phone) => {
  const trimmed = String(phone || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('+91')) {
    return trimmed.slice(3).trim();
  }
  return trimmed;
};

export const validateEmail = (email) =>
  /^\S+@\S+\.\S+$/.test(normalizeEmail(email));

export const validatePhone = (phone) =>
  /^[6-9]\d{9}$/.test(normalizeIndianPhone(phone));

export const validatePassword = (password) =>
  password.length >= 6;

// Resolve a validation message through the optional translator, falling back to
// the original English message when no translator is supplied.
const translate = (t, key, english, vars) =>
  typeof t === 'function' ? t(key, vars) : english;

/**
 * Returns a strength score 0–4, a translation key (labelKey) and a label.
 */
export const passwordStrength = (password, t) => {
  if (!password) return { score: 0, labelKey: '', label: '', color: '' };
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9!@#$%^&*]/.test(password)) score++;
  const levels = [
    { labelKey: 'validation.strengthTooShort', label: 'Too short', color: '#EF4444' },
    { labelKey: 'validation.strengthWeak',     label: 'Weak',      color: '#F97316' },
    { labelKey: 'validation.strengthFair',     label: 'Fair',      color: '#F59E0B' },
    { labelKey: 'validation.strengthGood',     label: 'Good',      color: '#3B82F6' },
    { labelKey: 'validation.strengthStrong',   label: 'Strong',    color: '#10B981' },
  ];
  const level = levels[score];
  return {
    score,
    labelKey: level.labelKey,
    label: translate(t, level.labelKey, level.label),
    color: level.color,
  };
};

export const validateRegisterForm = ({ name, email, phone, password, confirmPassword }, t) => {
  const errors = {};
  if (!name.trim()) errors.name = translate(t, 'validation.nameRequired', 'Full name is required.');
  if (!email.trim()) errors.email = translate(t, 'validation.emailRequired', 'Email address is required.');
  else if (!validateEmail(email)) errors.email = translate(t, 'validation.emailInvalid', 'Enter a valid email address.');
  if (!phone.trim()) errors.phone = translate(t, 'validation.phoneRequired', 'Mobile number is required.');
  else if (!validatePhone(phone)) errors.phone = translate(t, 'validation.phoneInvalid', 'Enter a valid 10-digit Indian mobile number.');
  if (!password) errors.password = translate(t, 'validation.passwordRequired', 'Password is required.');
  else if (!validatePassword(password)) errors.password = translate(t, 'validation.passwordMin', 'Password must be at least 6 characters.');
  if (!confirmPassword) errors.confirmPassword = translate(t, 'validation.confirmRequired', 'Please confirm your password.');
  else if (password !== confirmPassword) errors.confirmPassword = translate(t, 'validation.passwordMismatch', 'Passwords do not match.');
  return errors;
};

export const validateLoginForm = ({ email, password }, t) => {
  const errors = {};
  if (!email.trim()) errors.email = translate(t, 'validation.emailRequired', 'Email address is required.');
  else if (!validateEmail(email)) errors.email = translate(t, 'validation.emailInvalid', 'Enter a valid email address.');
  if (!password) errors.password = translate(t, 'validation.passwordRequired', 'Password is required.');
  return errors;
};

export const validateCustomerForm = ({ name, phone, email, address, notes }, t) => {
  const errors = {};
  if (!name?.trim()) errors.name = translate(t, 'validation.customerNameRequired', 'Customer name is required.');
  else if (name.trim().length > 100) errors.name = translate(t, 'validation.nameMax', 'Name cannot exceed 100 characters.');

  const normalizedPhone = normalizeIndianPhone(phone);
  if (!normalizedPhone) {
    errors.phone = translate(t, 'validation.customerPhoneRequired', 'Mobile number is required.');
  } else if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
    errors.phone = translate(t, 'validation.customerPhoneInvalid', 'Enter a valid 10-digit Indian mobile number (digits only, starting with 6–9).');
  }

  const normalizedEmail = normalizeEmail(email);
  if (normalizedEmail && !/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
    errors.email = translate(t, 'validation.emailInvalid', 'Enter a valid email address.');
  }

  if (address && address.trim().length > 500) errors.address = translate(t, 'validation.addressMax', 'Address cannot exceed 500 characters.');
  if (notes && notes.trim().length > 1000) errors.notes = translate(t, 'validation.notesMax', 'Notes cannot exceed 1000 characters.');
  return errors;
};

export const validateTransactionForm = ({ customerId, type, amount, transactionDate, description, notes }, t) => {
  const errors = {};
  if (!customerId?.trim()) errors.customerId = translate(t, 'validation.customerRequired', 'Please select a customer.');
  if (!['credit', 'payment', 'purchase', 'adjustment'].includes(type)) {
    errors.type = translate(t, 'validation.typeInvalid', 'Please select a valid transaction type.');
  }
  const num = Number(amount);
  if (amount === '' || amount === null || amount === undefined) {
    errors.amount = translate(t, 'validation.amountRequired', 'Amount is required.');
  } else if (!Number.isFinite(num) || num <= 0) {
    errors.amount = translate(t, 'validation.amountPositive', 'Amount must be greater than 0.');
  }
  if (!transactionDate) {
    errors.transactionDate = translate(t, 'validation.dateRequired', 'Transaction date is required.');
  } else if (Number.isNaN(new Date(transactionDate).getTime())) {
    errors.transactionDate = translate(t, 'validation.dateInvalid', 'Enter a valid date.');
  }
  if (description && description.trim().length > 300) {
    errors.description = translate(t, 'validation.descriptionMax', 'Description cannot exceed 300 characters.');
  }
  if (notes && notes.trim().length > 1000) {
    errors.notes = translate(t, 'validation.notesMax', 'Notes cannot exceed 1000 characters.');
  }
  return errors;
};

export const validateReminderForm = ({
  customerId,
  amount,
  maxAmount,
  dueDate,
  reminderDate,
  reminderTime,
  channel,
  customer,
  message,
}, t) => {
  const errors = {};
  if (!customerId?.trim()) errors.customerId = translate(t, 'validation.customerRequired', 'Please select a customer.');

  const num = Number(amount);
  if (amount === '' || amount === null || amount === undefined) {
    errors.amount = translate(t, 'validation.reminderAmountRequired', 'Reminder amount is required.');
  } else if (!Number.isFinite(num) || num <= 0) {
    errors.amount = translate(t, 'validation.reminderAmountPositive', 'Reminder amount must be greater than 0.');
  } else if (typeof maxAmount === 'number' && maxAmount > 0 && num > maxAmount) {
    errors.amount = translate(
      t,
      'validation.reminderAmountExceeds',
      `Reminder amount cannot exceed outstanding balance (₹${maxAmount}).`,
      { amount: maxAmount },
    );
  }

  if (typeof maxAmount === 'number' && maxAmount <= 0 && customerId) {
    errors.customerId = translate(t, 'validation.noOutstanding', 'This customer has no outstanding balance.');
  }

  if (!dueDate) errors.dueDate = translate(t, 'validation.dueDateRequired', 'Payment due date is required.');
  else if (Number.isNaN(new Date(dueDate).getTime())) errors.dueDate = translate(t, 'validation.dueDateInvalid', 'Enter a valid due date.');

  if (!reminderDate) errors.reminderDate = translate(t, 'validation.reminderDateRequired', 'Reminder date is required.');
  if (!reminderTime || !/^\d{2}:\d{2}$/.test(reminderTime)) {
    errors.reminderTime = translate(t, 'validation.reminderTimeRequired', 'Reminder time is required.');
  }

  if (customer) {
    const hasPhone = validatePhone(customer.phone);
    const hasEmail = validateEmail(customer.email);
    if ((channel === 'whatsapp' || channel === 'sms') && !hasPhone) {
      errors.channel = translate(t, 'validation.channelPhoneRequired', 'Valid 10-digit phone number is required for this channel.');
    }
    if (channel === 'email' && !hasEmail) {
      errors.channel = translate(t, 'validation.channelEmailRequired', 'Valid email address is required for Email reminders.');
    }
  }

  if (message && message.trim().length > 1000) {
    errors.message = translate(t, 'validation.messageMax', 'Message cannot exceed 1000 characters.');
  }

  return errors;
};
