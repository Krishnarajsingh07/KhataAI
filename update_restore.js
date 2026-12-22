const fs = require('fs');
let content = fs.readFileSync('server/controllers/businessController.js', 'utf8');

const oldBlock = "const restoreBusiness = async (req, res) => {\r\n  try {\r\n    if (!checkDB(res)) return;\r\n\r\n    const biz = await Business.findById(req.params.id);";
const newBlock = "const restoreBusiness = async (req, res) => {\r\n  try {\r\n    if (!checkDB(res)) return;\r\n\r\n    const biz = await Business.findById(req.params.id);\r\n    if (biz && biz.owner.toString() !== req.user._id.toString()) {\r\n      return res.status(403).json({ success: false, message: 'Access denied.' });\r\n    }";

if (content.includes(oldBlock)) {
  content = content.replace(oldBlock, newBlock);
  fs.writeFileSync('server/controllers/businessController.js', content, 'utf8');
  console.log('SUCCESS: restoreBusiness updated');
} else {
  console.log('FAIL: oldBlock not found');
}