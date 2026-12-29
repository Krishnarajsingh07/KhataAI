const fs = require('fs');
const path = require('path');
function walk(dir, acc=[]) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, acc);
    else if (/\.(jsx?|tsx?)$/.test(f)) acc.push(p);
  }
  return acc;
}
const files = walk('client/src');
const re = /t\(['"`]common\.(en|hi|hinglish|mr|gu)['"`]\)/g;
for (const f of files) {
  const c = fs.readFileSync(f, 'utf8');
  let m;
  while ((m = re.exec(c)) !== null) {
    console.log(f + ' -> ' + m[0]);
  }
}
