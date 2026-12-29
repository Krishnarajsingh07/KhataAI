import common from './common';
import nav from './nav';
import auth from './auth';
import validation from './validation';
import dashboard from './dashboard';
import customers from './customers';
import transactions from './transactions';
import reminders from './reminders';
import notifications from './notifications';
import analytics from './analytics';
import productSales from './productSales';
import equipmentAnalytics from './equipmentAnalytics';
import inventory from './inventory';
import documents from './documents';
import ocr from './ocr';
import assistant from './assistant';
import voice from './voice';
import settings from './settings';
import payments from './payments';
import billing from './billing';

const NAMESPACES = {
  common,
  nav,
  auth,
  validation,
  dashboard,
  customers,
  transactions,
  reminders,
  notifications,
  analytics,
  productSales,
  equipmentAnalytics,
  inventory,
  documents,
  ocr,
  assistant,
  voice,
  settings,
  payments,
  billing,
};

export const LANG_CODES = ['en', 'hi', 'hinglish', 'mr', 'gu'];

// Build flat maps keyed by `${namespace}.${key}` for each language.
const translations = { en: {}, hi: {}, hinglish: {}, mr: {}, gu: {} };

for (const [ns, byLang] of Object.entries(NAMESPACES)) {
  for (const code of LANG_CODES) {
    const bucket = byLang[code] || {};
    for (const [key, value] of Object.entries(bucket)) {
      translations[code][`${ns}.${key}`] = value;
    }
  }
}

export default translations;
