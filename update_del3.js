const fs = require('fs');
let content = fs.readFileSync('server/controllers/businessController.js', 'utf8');

const oldBlock = "const deleteBusiness = async (req, res) => {\r\n  try {\r\n    if (!checkDB(res)) return;\r\n\r\n    const biz = await assertBusinessOwner(req.params.id, req.user._id, res);\r\n    if (!biz) return;";

const newBlock = "const deleteBusiness = async (req, res) => {\r\n  try {\r\n    if (!checkDB(res)) return;\r\n\r\n    const { confirmName } = req.body || {};\r\n    const biz = await assertBusinessOwner(req.params.id, req.user._id, res);\r\n    if (!biz) return;\r\n\r\n    if (!confirmName || confirmName.trim().toLowerCase() !== biz.name.toLowerCase()) {\r\n      return res.status(400).json({\r\n        success: false,\r\n        message: 'Confirmation name does not match the business name.',\n      });\r\n    }";

if (content.includes(oldBlock)) {
  content = content.replace(oldBlock, newBlock);
  // Also fix isDefault = false and oldest promotion
  content = content.replace(
    "biz.isActive = false;\r\n    biz.deletedAt = new Date();",
    "biz.isActive = false;\r\n    biz.isDefault = false;\r\n    biz.deletedAt = new Date();"
  );
  content = content.replace(
    "const another = await Business.findOne({\r\n        owner: req.user._id,\r\n        _id: { $ne: biz._id },\r\n        isActive: true,\r\n      });",
    "const another = await Business.findOne({\r\n        owner: req.user._id,\r\n        _id: { $ne: biz._id },\r\n        isActive: true,\r\n      }).sort({ createdAt: 1 });"
  );
  fs.writeFileSync('server/controllers/businessController.js', content, 'utf8');
  console.log('SUCCESS: deleteBusiness updated');
} else {
  console.log('FAIL: oldBlock not found');
}