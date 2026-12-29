try {
  const fs = require('fs');
  const path = require('path');
  
  // Check for vercel.json
  try {
    const vc = fs.readFileSync(path.join('C:/Users/Lenovo/OneDrive/Desktop/MLOP/khataai', 'vercel.json'), 'utf8');
    console.log('=== vercel.json ===');
    console.log(vc);
  } catch(e) { console.log('vercel.json not found:', e.message); }
  
  // Check for sw.js
  try {
    const sw = fs.readFileSync(path.join('C:/Users/Lenovo/OneDrive/Desktop/MLOP/khataai/client', 'sw.js'), 'utf8');
    console.log('=== sw.js ===');
    console.log(sw.substring(0, 2000));
  } catch(e) { console.log('sw.js not found:', e.message); }
  
  // Check for index.html in dist
  try {
    const distIdx = fs.readFileSync(path.join('C:/Users/Lenovo/OneDrive/Desktop/MLOP/khataai/client/dist', 'index.html'), 'utf8');
    console.log('=== dist/index.html (first 2000 chars) ===');
    console.log(distIdx.substring(0, 2000));
  } catch(e) { console.log('dist/index.html not found:', e.message); }
  
  // Check package.json for sw precache
  try {
    const pkg = fs.readFileSync(path.join('C:/Users/Lenovo/OneDrive/Desktop/MLOP/khataai/client', 'package.json'), 'utf8');
    console.log('=== package.json scripts ===');
    // Extract scripts section
    const scriptsMatch = pkg.match(/\"scripts\":\s*\{([^}]+)\}/);
    if (scriptsMatch) console.log('scripts:', scriptsMatch[1]);
    // Check for sw precache
    if (pkg.includes('sw-precache')) console.log('Has sw-precache');
    if (pkg.includes('workbox')) console.log('Has workbox');
  } catch(e) { console.log('package.json error:', e.message); }
  
} catch(e) { console.error('Fatal:', e); }
