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

/**
 * Returns a strength score 0–4 and a label.
 */
export const passwordStrength = (password) => {
  if (!password) return { score: 0, label: '', color: '' };
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9!@#$%^&*]/.test(password)) score++;
  const levels = [
    { label: 'Too short',  color: '#EF4444' },
    { label: 'Weak',       color: '#F97316' },
    { label: 'Fair',       color: '#F59E0B' },
    { label: 'Good',       color: '#3B82F6' },
    { label: 'Strong',     color: '#10B981' },
  ];
  return { score, ...levels[score] };
};

export const validateRegisterForm = ({ name, email, phone, password, confirmPassword }) => {
  const errors = {};
  if (!name.trim()) errors.name = 'Full name is required.';
  if (!email.trim()) errors.email = 'Email address is required.';
  else if (!validateEmail(email)) errors.email = 'Enter a valid email address.';
  if (!phone.trim()) errors.phone = 'Mobile number is required.';
  else if (!validatePhone(phone)) errors.phone = 'Enter a valid 10-digit Indian mobile number.';
  if (!password) errors.password = 'Password is required.';
  else if (!validatePassword(password)) errors.password = 'Password must be at least 6 characters.';
  if (!confirmPassword) errors.confirmPassword = 'Please confirm your password.';
  else if (password !== confirmPassword) errors.confirmPassword = 'Passwords do not match.';
  return errors;
};

export const validateLoginForm = ({ email, password }) => {
  const errors = {};
  if (!email.trim()) errors.email = 'Email address is required.';
  else if (!validateEmail(email)) errors.email = 'Enter a valid email address.';
  if (!password) errors.password = 'Password is required.';
  return errors;
};

export const validateCustomerForm = ({ name, phone, email, address, notes }) => {
  const errors = {};
  if (!name?.trim()) errors.name = 'Customer name is required.';
  else if (name.trim().length > 100) errors.name = 'Name cannot exceed 100 characters.';

  const normalizedPhone = normalizeIndianPhone(phone);
  if (normalizedPhone && !/^[6-9]\d{9}$/.test(normalizedPhone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number (digits only, starting with 6–9).';
  }

  const normalizedEmail = normalizeEmail(email);
  if (normalizedEmail && !/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
    errors.email = 'Enter a valid email address.';
  }

  if (address && address.trim().length > 500) errors.address = 'Address cannot exceed 500 characters.';
  if (notes && notes.trim().length > 1000) errors.notes = 'Notes cannot exceed 1000 characters.';
  return errors;
};

export const validateTransactionForm = ({ customerId, type, amount, transactionDate, description, notes }) => {
  const errors = {};
  if (!customerId?.trim()) errors.customerId = 'Please select a customer.';
  if (!['credit', 'payment', 'purchase', 'adjustment'].includes(type)) {
    errors.type = 'Please select a valid transaction type.';
  }
  const num = Number(amount);
  if (amount === '' || amount === null || amount === undefined) {
    errors.amount = 'Amount is required.';
  } else if (!Number.isFinite(num) || num <= 0) {
    errors.amount = 'Amount must be greater than 0.';
  }
  if (!transactionDate) {
    errors.transactionDate = 'Transaction date is required.';
  } else if (Number.isNaN(new Date(transactionDate).getTime())) {
    errors.transactionDate = 'Enter a valid date.';
  }
  if (description && description.trim().length > 300) {
    errors.description = 'Description cannot exceed 300 characters.';
  }
  if (notes && notes.trim().length > 1000) {
    errors.notes = 'Notes cannot exceed 1000 characters.';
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
}) => {
  const errors = {};
  if (!customerId?.trim()) errors.customerId = 'Please select a customer.';

  const num = Number(amount);
  if (amount === '' || amount === null || amount === undefined) {
    errors.amount = 'Reminder amount is required.';
  } else if (!Number.isFinite(num) || num <= 0) {
    errors.amount = 'Reminder amount must be greater than 0.';
  } else if (typeof maxAmount === 'number' && maxAmount > 0 && num > maxAmount) {
    errors.amount = `Reminder amount cannot exceed outstanding balance (₹${maxAmount}).`;
  }

  if (typeof maxAmount === 'number' && maxAmount <= 0 && customerId) {
    errors.customerId = 'This customer has no outstanding balance.';
  }

  if (!dueDate) errors.dueDate = 'Payment due date is required.';
  else if (Number.isNaN(new Date(dueDate).getTime())) errors.dueDate = 'Enter a valid due date.';

  if (!reminderDate) errors.reminderDate = 'Reminder date is required.';
  if (!reminderTime || !/^\d{2}:\d{2}$/.test(reminderTime)) {
    errors.reminderTime = 'Reminder time is required.';
  }

  if (customer) {
    const hasPhone = validatePhone(customer.phone);
    const hasEmail = validateEmail(customer.email);
    if ((channel === 'whatsapp' || channel === 'sms') && !hasPhone) {
      errors.channel = 'Valid 10-digit phone number is required for this channel.';
    }
    if (channel === 'email' && !hasEmail) {
      errors.channel = 'Valid email address is required for Email reminders.';
    }
  }

  if (message && message.trim().length > 1000) {
    errors.message = 'Message cannot exceed 1000 characters.';
  }

  return errors;
};
