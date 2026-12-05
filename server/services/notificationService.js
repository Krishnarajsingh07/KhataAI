const Notification = require('../models/Notification');

const REMINDER_TEMPLATES = {
  english:
    'Hello {customerName}, this is a friendly reminder regarding your pending payment of ₹{amount}. Please let us know when we can expect the payment. Thank you!',
  hindi:
    'नमस्ते {customerName}, आपके ₹{amount} के बकाया भुगतान के संबंध में यह एक विनम्र रिमाइंडर है। कृपया भुगतान की संभावित तारीख बताएं। धन्यवाद!',
};

const formatCurrencyNumber = (amount) => {
  const num = Number(amount) || 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  });
};

const renderReminderMessage = (template, { customerName, amount }) => {
  const safeName = customerName || 'Customer';
  const safeAmount = formatCurrencyNumber(amount);
  return String(template || REMINDER_TEMPLATES.english)
    .replace(/\{customerName\}/g, safeName)
    .replace(/\{amount\}/g, safeAmount);
};

const isValidIndianPhone = (phone) => /^[6-9]\d{9}$/.test(String(phone || '').trim());
const isValidEmail = (email) => /^\S+@\S+\.\S+$/.test(String(email || '').trim());

const buildWhatsAppLink = (phone, message) => {
  const normalized = String(phone || '').trim();
  if (!isValidIndianPhone(normalized)) return null;
  return `https://wa.me/91${normalized}?text=${encodeURIComponent(message || '')}`;
};

const getContactAvailability = (customer) => {
  const phoneValid = isValidIndianPhone(customer?.phone);
  const emailValid = isValidEmail(customer?.email);
  return {
    hasPhone: phoneValid,
    hasEmail: emailValid,
    phone: phoneValid ? customer.phone.trim() : '',
    email: emailValid ? customer.email.trim().toLowerCase() : '',
  };
};

const prepareChannelDelivery = ({ channel, customer, message, amount }) => {
  const contact = getContactAvailability(customer);
  const renderedMessage =
    (message && message.trim()) ||
    renderReminderMessage(REMINDER_TEMPLATES.english, {
      customerName: customer?.name,
      amount,
    });

  if (channel === 'whatsapp') {
    if (!contact.hasPhone) {
      return {
        ready: false,
        channel,
        deliveryStatus: 'not_sent',
        providerConfigured: true,
        whatsappUrl: null,
        message: renderedMessage,
        reason: 'Phone number not available or invalid for WhatsApp.',
      };
    }
    return {
      ready: true,
      channel,
      deliveryStatus: 'prepared',
      providerConfigured: true,
      whatsappUrl: buildWhatsAppLink(contact.phone, renderedMessage),
      message: renderedMessage,
      reason: '',
    };
  }

  if (channel === 'sms') {
    return {
      ready: contact.hasPhone,
      channel,
      deliveryStatus: 'not_sent',
      providerConfigured: false,
      smsRecipient: contact.hasPhone ? `+91${contact.phone}` : null,
      message: renderedMessage,
      reason: contact.hasPhone
        ? 'SMS provider is not configured. Template prepared for future SMS integration.'
        : 'Phone number not available for SMS.',
    };
  }

  if (channel === 'email') {
    return {
      ready: contact.hasEmail,
      channel,
      deliveryStatus: 'not_sent',
      providerConfigured: false,
      emailRecipient: contact.hasEmail ? contact.email : null,
      emailSubject: `Payment Reminder — ₹${formatCurrencyNumber(amount)}`,
      message: renderedMessage,
      reason: contact.hasEmail
        ? 'Email provider is not configured. Template prepared for future email integration.'
        : 'Email address not available.',
    };
  }

  return {
    ready: true,
    channel: 'in_app',
    deliveryStatus: 'prepared',
    providerConfigured: true,
    message: renderedMessage,
    reason: '',
  };
};

const createNotificationDeduped = async ({
  owner,
  customer = null,
  reminder = null,
  transaction = null,
  type,
  title,
  description,
  dedupeKey = '',
}) => {
  try {
    if (dedupeKey) {
      return await Notification.findOneAndUpdate(
        { owner, dedupeKey },
        {
          $setOnInsert: {
            owner,
            customer,
            reminder,
            transaction,
            type,
            title,
            description,
            dedupeKey,
            isRead: false,
          },
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    return await Notification.create({
      owner,
      customer,
      reminder,
      transaction,
      type,
      title,
      description,
      isRead: false,
    });
  } catch (err) {
    if (err.code === 11000) {
      return null;
    }
    throw err;
  }
};

const createPaymentReceivedNotification = async ({ owner, customer, transaction }) => {
  if (!owner || !customer || !transaction) return null;
  const amountText = formatCurrencyNumber(transaction.amount);
  return createNotificationDeduped({
    owner,
    customer: customer._id,
    transaction: transaction._id,
    type: 'payment_received',
    title: 'Payment Received',
    description: `Received ₹${amountText} from ${customer.name}.`,
    dedupeKey: `payment_received:${transaction._id}`,
  });
};

const createReminderCompletedNotification = async ({ owner, customer, reminder }) => {
  if (!owner || !customer || !reminder) return null;
  const amountText = formatCurrencyNumber(reminder.amount);
  return createNotificationDeduped({
    owner,
    customer: customer._id,
    reminder: reminder._id,
    type: 'reminder_completed',
    title: 'Reminder Completed',
    description: `Follow-up reminder of ₹${amountText} for ${customer.name} marked as completed.`,
    dedupeKey: `reminder_completed:${reminder._id}`,
  });
};

module.exports = {
  REMINDER_TEMPLATES,
  formatCurrencyNumber,
  renderReminderMessage,
  isValidIndianPhone,
  isValidEmail,
  buildWhatsAppLink,
  getContactAvailability,
  prepareChannelDelivery,
  createNotificationDeduped,
  createPaymentReceivedNotification,
  createReminderCompletedNotification,
};
