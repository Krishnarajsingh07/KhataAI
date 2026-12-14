const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
const { attachBusinessScope, requireBusinessScope } = require('../middleware/businessScope');
const {
  createTransaction,
  getTransactions,
  getTransactionSummary,
  getCustomerTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
} = require('../controllers/transactionController');

// All transaction routes require a valid JWT
router.use(protect);
// Resolve + verify the selected business (scopes every query to that business)
router.use(attachBusinessScope);
router.use(requireBusinessScope);

// Specific paths must precede /:id
router.get('/summary', getTransactionSummary);
router.get('/customer/:customerId', getCustomerTransactions);

router.route('/')
  .get(getTransactions)
  .post(createTransaction);

router.route('/:id')
  .get(getTransactionById)
  .put(updateTransaction)
  .delete(deleteTransaction);

module.exports = router;
