const fs = require('fs');
let content = fs.readFileSync('client/src/i18n/translations/index.js', 'utf8');

const oldImport = "import voice from './voice';";
const newImport = "import voice from './voice';\nimport settings from './settings';";
content = content.replace(oldImport, newImport);

const oldNamespaces = "const NAMESPACES = {\n  common,\n  nav,\n  auth,\n  validation,\n  dashboard,\n  customers,\n  transactions,\n  reminders,\n  notifications,\n  analytics,\n  productSales,\n  equipmentAnalytics,\n  inventory,\n  documents,\n  ocr,\n  assistant,\n  voice,\n};";

const newNamespaces = "const NAMESPACES = {\n  common,\n  nav,\n  auth,\n  validation,\n  dashboard,\n  customers,\n  transactions,\n  reminders,\n  notifications,\n  analytics,\n  productSales,\n  equipmentAnalytics,\n  inventory,\n  documents,\n  ocr,\n  assistant,\n  voice,\n  settings,\n};";

content = content.replace(oldNamespaces, newNamespaces);

fs.writeFileSync('client/src/i18n/translations/index.js', content, 'utf8');
console.log('SUCCESS: settings namespace added to index.js');
