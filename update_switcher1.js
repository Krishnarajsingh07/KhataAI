const fs = require('fs');
let content = fs.readFileSync('client/src/components/business/BusinessSwitcher.jsx', 'utf8');

const oldBlock = "3-dot menu — shown on hover (desktop) / tap (mobile) */}\n      <button\n        type=\"button\"\n        onClick={(e) => {\n          e.stopPropagation();\n          setRowMenuOpen((v) => !v);\n        }}\n        className=\"absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity\"\n      >\n        <MoreVertical size={14} style={{ color: '#A8A29E' }} />\n      </button>";

const newBlock = "3-dot menu — always visible */}\n      <button\n        type=\"button\"\n        onClick={(e) => {\n          e.stopPropagation();\n          setRowMenuOpen((v) => !v);\n        }}\n        className=\"absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center transition-opacity\"\n        style={{ opacity: 1, color: '#A8A29E' }}\n      >\n        <MoreVertical size={14} />\n      </button>";

if (content.includes(oldBlock)) {
  content = content.replace(oldBlock, newBlock);
  fs.writeFileSync('client/src/components/business/BusinessSwitcher.jsx', content, 'utf8');
  console.log('SUCCESS: File updated');
} else {
  console.log('FAIL: oldBlock not found');
}