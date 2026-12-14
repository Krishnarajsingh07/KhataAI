'use strict';
const express = require('express');
const protect  = require('../middleware/protect');
const { attachBusinessScope, requireBusinessScope } = require('../middleware/businessScope');
const {
  createService, getServices, updateService, deleteService,
  createBill, getBills, getBillById, deleteBill,
  collectPayment, cancelBill,
  getBillingSummary,
} = require('../controllers/billingController');

const router = express.Router();
router.use(protect);
// Resolve + verify the selected business so bills/products are isolated per business.
router.use(attachBusinessScope);
router.use(requireBusinessScope);

// Service routes
router.get   ('/services',      getServices);
router.post  ('/services',      createService);
router.put   ('/services/:id',  updateService);
router.delete('/services/:id',  deleteService);

// Bill routes — /summary must be before /:id
router.get   ('/bills/summary',       getBillingSummary);
router.get   ('/bills',               getBills);
router.post  ('/bills',               createBill);
router.get   ('/bills/:id',           getBillById);
router.delete('/bills/:id',           deleteBill);
router.patch ('/bills/:id/collect',   collectPayment);   // Priority 2
router.patch ('/bills/:id/cancel',    cancelBill);       // Priority 3

module.exports = router;
