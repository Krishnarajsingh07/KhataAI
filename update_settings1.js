const fs = require('fs');
let content = fs.readFileSync('client/src/pages/SettingsPage.jsx', 'utf8');

const oldImport = "import api from '../services/api';";
const newImport = "import api, { renameBusiness, deleteBusiness, restoreBusiness, fetchDeletedBusinesses } from '../services/api';\nimport { useBusiness } from '../context/business-context';";
content = content.replace(oldImport, newImport);

const oldInit = "const initialBusiness = {\n    businessName: user?.business?.businessName || '',";
const newInit = "const { activeBusiness, refresh: refreshBusinessList } = useBusiness();\n  const initialBusiness = {\n    businessName: activeBusiness?.name || '',";
content = content.replace(oldInit, newInit);

fs.writeFileSync('client/src/pages/SettingsPage.jsx', content, 'utf8');
console.log('SUCCESS: SettingsPage updated imports and state');
