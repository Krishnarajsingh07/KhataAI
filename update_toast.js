const fs = require('fs');
let content = fs.readFileSync('client/src/components/ui/Toast.jsx', 'utf8');

const oldSig = "export default function Toast({\n  message,\n  type = 'success',\n  onClose,\n  duration = 4000,\n}) {";

const newSig = "export default function Toast({\n  message,\n  type = 'success',\n  onClose,\n  duration = 4000,\n  action = null,\n}) {";

if (content.includes(oldSig)) {
  content = content.replace(oldSig, newSig);
  fs.writeFileSync('client/src/components/ui/Toast.jsx', content, 'utf8');
  console.log('SUCCESS: Toast signature updated');
} else {
  console.log('FAIL: signature not found');
  const idx = content.indexOf("export default function Toast");
  console.log('Found at:', idx);
  console.log('Context:', content.substring(idx, idx+150));
}