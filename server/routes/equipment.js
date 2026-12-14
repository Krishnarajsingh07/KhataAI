'use strict';
const express = require('express');
const protect = require('../middleware/protect');
const { attachBusinessScope } = require('../middleware/businessScope');
const {
  listEquipment, createEquipment, getEquipment, updateEquipment, deleteEquipment,
  createUsage, listUsage,
} = require('../controllers/equipmentController');

const router = express.Router();

// Equipment management is always business-scoped: the JWT owner is verified and
// the selected business must belong to them (attachBusinessScope rejects 403).
router.use(protect);
router.use(attachBusinessScope);

// Usage routes must precede /:id so they are not shadowed.
router.get ('/usage',    listUsage);
router.post('/usage',    createUsage);

router.get   ('/',    listEquipment);
router.post  ('/',    createEquipment);
router.get   ('/:id', getEquipment);
router.put   ('/:id', updateEquipment);
router.delete('/:id', deleteEquipment);

module.exports = router;
