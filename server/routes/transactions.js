const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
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
