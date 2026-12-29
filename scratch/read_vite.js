const fs = require('fs');
try {
  const content = fs.readFileSync('C:/Users/Lenovo/OneDrive/Desktop/MLOP/khataai/client/vite.config.js', 'utf8');
  console.log(content);
} catch(e) {
  console.log('File not found or error:', e.message);
}
