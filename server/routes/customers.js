const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
const { attachBusinessScope, requireBusinessScope } = require('../middleware/businessScope');
const {
  createCustomer,
  getCustomers,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
} = require('../controllers/customerController');

// All customer routes require a valid JWT
router.use(protect);
// Resolve + verify the selected business (scopes every query to that business)
router.use(attachBusinessScope);
router.use(requireBusinessScope);

router.route('/')
  .get(getCustomers)
  .post(createCustomer);

router.route('/:id')
  .get(getCustomerById)
  .put(updateCustomer)
  .delete(deleteCustomer);

module.exports = router;
