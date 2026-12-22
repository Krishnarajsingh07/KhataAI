const fs = require('fs');
let content = fs.readFileSync('server/controllers/businessController.js', 'utf8');

const oldDelete = `const deleteBusiness = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const biz = await assertBusinessOwner(req.params.id, req.user._id, res);
    if (!biz) return;

    // Cannot delete the user's only active business
    const activeCount = await Business.countDocuments({
      owner: req.user._id,
      isActive: true,
    });
    if (activeCount <= 1 && biz.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete your only active business. Add another business first.',
      });
    }

    // If this is the default, promote another active business to default
    if (biz.isDefault) {
      const another = await Business.findOne({
        owner: req.user._id,
        _id: { $ne: biz._id },
        isActive: true,
      });
      if (another) {
        another.isDefault = true;
        await another.save();
      }
    }

    biz.isActive = false;
    biz.deletedAt = new Date();
    biz.deletedBy = req.user._id;
    await biz.save();`;

const newDelete = `const deleteBusiness = async (req, res) => {
  try {
    if (!checkDB(res)) return;

    const { confirmName } = req.body || {};
    const biz = await assertBusinessOwner(req.params.id, req.user._id, res);
    if (!biz) return;

    if (!confirmName || confirmName.trim().toLowerCase() !== biz.name.toLowerCase()) {
      return res.status(400).json({
        success: false,
        message: 'Confirmation name does not match the business name.',
      });
    }

    // Cannot delete the user's only active business
    const activeCount = await Business.countDocuments({
      owner: req.user._id,
      isActive: true,
    });
    if (activeCount <= 1 && biz.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete your only active business. Add another business first.',
      });
    }

    // If this is the default, promote the oldest other active business to default
    if (biz.isDefault) {
      const another = await Business.findOne({
        owner: req.user._id,
        _id: { $ne: biz._id },
        isActive: true,
      }).sort({ createdAt: 1 });
      if (another) {
        another.isDefault = true;
        await another.save();
      }
    }

    biz.isActive = false;
    biz.isDefault = false;
    biz.deletedAt = new Date();
    biz.deletedBy = req.user._id;
    await biz.save();`;

if (content.includes(oldDelete)) {
  content = content.replace(oldDelete, newDelete);
  fs.writeFileSync('server/controllers/businessController.js', content, 'utf8');
  console.log('SUCCESS: deleteBusiness updated');
} else {
  console.log('FAIL: oldDelete not found');
}