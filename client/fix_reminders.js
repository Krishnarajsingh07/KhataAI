const fs = require('fs');
const p = 'src/pages/RemindersPage.jsx';
let s = fs.readFileSync(p, 'utf8');
const fnStart = s.indexOf('function SummaryCard');
const fnEnd = s.indexOf(');', s.indexOf('function SummaryCard')) + 2;
const oldFn = s.slice(fnStart, fnEnd);
const newFn = "function SummaryCard({ icon: Icon, label, value, accent, active, onClick }) {\n  const chipVariant = accent === 'var(--success)' ? 'green' : accent === 'var(--warning)' ? 'orange' : accent === 'var(--info)' ? 'blue' : 'purple';\n  return (\n    <button\n      type=\"button\"\n      onClick={onClick}\n      className={`card-3d flex flex-col gap-3 ${onClick ? 'cursor-pointer' : ''} ${active ? 'border-[var(--ds-emerald)] ring-2 ring-[var(--ds-emerald)]' : ''}`}\n      title={label}\n      style={{ padding: '24px', minHeight: '150px' }}\n    >\n      <div className={`chip-3d chip-3d--${chipVariant}`}>\n        <Icon size={20} />\n      </div>\n      <p className=\"text-[15px] font-medium text-[var(--ds-muted)]\" style={{ marginTop: '12px' }}>{label}</p>\n      <p className=\"text-[32px] font-bold text-[var(--ds-ink)]\" style={{ fontVariantNumeric: 'tabular-nums', marginTop: '12px', marginBottom: '0' }}>{value}</p>\n    </button>\n  );\n}";
s = s.replace(oldFn, newFn);
fs.writeFileSync(p, s);
console.log('done');
"