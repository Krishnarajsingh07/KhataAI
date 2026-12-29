#!/usr/bin/env node
/**
 * i18n Key Completeness Check
 * Fails the build if any translation key used in the codebase is missing
 * from any language file (en, hi, hinglish, mr, gu).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LANG_CODES = ['en', 'hi', 'hinglish', 'mr', 'gu'];
const NAMESPACES = [
  'common', 'nav', 'auth', 'validation', 'dashboard', 'customers',
  'transactions', 'reminders', 'notifications', 'analytics', 'productSales',
  'equipmentAnalytics', 'inventory', 'documents', 'ocr', 'assistant', 'voice', 'settings', 'payments', 'billing'
];

// 1. Load all translation files directly and build the flat maps
const translations = { en: {}, hi: {}, hinglish: {}, mr: {}, gu: {} };

for (const ns of NAMESPACES) {
  const nsPath = path.join(__dirname, `../src/i18n/translations/${ns}.js`);
  let nsModule;
  try {
    nsModule = await import('file://' + nsPath.replace(/\\/g, '/'));
  } catch (err) {
    console.error(`❌  Could not load namespace ${ns} from ${nsPath}`);
    console.error(err.message);
    process.exit(1);
  }
  const byLang = nsModule.default;
  for (const code of LANG_CODES) {
    const bucket = byLang[code] || {};
    for (const [key, value] of Object.entries(bucket)) {
      translations[code][`${ns}.${key}`] = value;
    }
  }
}

// 2. Scan all source files for t('ns.key') / t(`ns.key`) patterns
const srcDir = path.join(__dirname, '../src');
const keyRegex = /t\(['"`]([a-zA-Z]+)\.([a-zA-Z0-9]+)['"`]\)/g;

function scanDirectory(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      scanDirectory(fullPath, fileList);
    } else if (/\.(jsx?|tsx?)$/.test(file)) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

const sourceFiles = scanDirectory(srcDir);
const usedKeys = new Set();

for (const file of sourceFiles) {
  const content = fs.readFileSync(file, 'utf-8');
  let match;
  while ((match = keyRegex.exec(content)) !== null) {
    const [, ns, key] = match;
    usedKeys.add(`${ns}.${key}`);
  }
}

console.log(`🔍  Scanned ${sourceFiles.length} source files`);
console.log(`🔑  Found ${usedKeys.size} unique translation keys in code`);

// 3. Check each language for missing keys
let hasErrors = false;
const missingByLang = {};

for (const lang of LANG_CODES) {
  const missing = [];
  for (const key of usedKeys) {
    if (!translations[lang] || !translations[lang][key]) {
      missing.push(key);
    }
  }
  if (missing.length > 0) {
    hasErrors = true;
    missingByLang[lang] = missing;
    console.error(`\n❌  ${lang.toUpperCase()} is missing ${missing.length} keys:`);
    for (const key of missing) {
      console.error(`      - ${key}`);
    }
  } else {
    console.log(`✅  ${lang.toUpperCase()} has all ${usedKeys.size} keys`);
  }
}

// 4. Check for keys in translation files that are NOT used in code (optional warning)
console.log('\n📋  Checking for unused keys in translation files...');
for (const lang of LANG_CODES) {
  const allKeys = Object.keys(translations[lang] || {});
  const unused = allKeys.filter(k => !usedKeys.has(k));
  if (unused.length > 0) {
    console.log(`⚠️  ${lang.toUpperCase()} has ${unused.length} unused keys (not an error)`);
  }
}

// 5. Exit with error if any language is missing keys
if (hasErrors) {
  console.error('\n💥  BUILD FAILED: Missing translation keys detected.');
  console.error('   Add the missing keys to each language file in src/i18n/translations/');
  process.exit(1);
} else {
  console.log('\n🎉  All translation keys present in all languages!');
  process.exit(0);
}