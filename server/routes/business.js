'use strict';
const express = require('express');
const protect  = require('../middleware/protect');
const {
  getBusinesses, createBusiness, getBusinessById,
  updateBusiness, setDefault, deleteBusiness, restoreBusiness,
  validateAccess, getMeta, getDeletedBusinesses,
} = require('../controllers/businessController');

const router = express.Router();

// Public metadata endpoint (no auth needed — just category info)
router.get('/meta', getMeta);

// All other business routes require JWT
router.use(protect);

router.get('/',                    getBusinesses);
router.get('/deleted',             getDeletedBusinesses);
router.post('/',                   createBusiness);
router.get('/validate/:id',        validateAccess);
router.get('/:id',                 getBusinessById);
router.put('/:id',                 updateBusiness);
router.patch('/:id/set-default',   setDefault);
router.delete('/:id',              deleteBusiness);
router.patch('/:id/restore',       restoreBusiness);

module.exports = router;
