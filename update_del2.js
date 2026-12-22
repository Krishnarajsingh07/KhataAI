const fs = require('fs');
let content = fs.readFileSync('server/controllers/businessController.js', 'utf8');

const oldBlock = "const deleteBusiness = async (req, res) => {\n  try {\n    if (!checkDB(res)) return;\n\n    const biz = await assertBusinessOwner(req.params.id, req.user._id, res);\n    if (!biz) return;";

const newBlock = "const deleteBusiness = async (req, res) => {\n  try {\n    if (!checkDB(res)) return;\n\n    const { confirmName } = req.body || {};\n    const biz = await assertBusinessOwner(req.params.id, req.user._id, res);\n    if (!biz) return;\n\n    if (!confirmName || confirmName.trim().toLowerCase() !== biz.name.toLowerCase()) {\n      return res.status(400).json({\n        success: false,\n        message: 'Confirmation name does not match the business name.',\n      });\n    }";

if (content.includes(oldBlock)) {
  content = content.replace(oldBlock, newBlock);
  // Also fix isDefault = false and oldest promotion
  content = content.replace(
    "biz.isActive = false;\n    biz.deletedAt = new Date();",
    "biz.isActive = false;\n    biz.isDefault = false;\n    biz.deletedAt = new Date();"
  );
  content = content.replace(
    "const another = await Business.findOne({\n        owner: req.user._id,\n        _id: { $ne: biz._id },\n        isActive: true,\n      });",
    "const another = await Business.findOne({\n        owner: req.user._id,\n        _id: { $ne: biz._id },\n        isActive: true,\n      }).sort({ createdAt: 1 });"
  );
  fs.writeFileSync('server/controllers/businessController.js', content, 'utf8');
  console.log('SUCCESS: deleteBusiness updated');
} else {
  console.log('FAIL: oldBlock not found');
}