const express = require('express');
const protect = require('../middleware/protect');
const { attachBusinessScope } = require('../middleware/businessScope');
const controller = require('../controllers/expenseController');

const router = express.Router();

// All expense routes require a valid JWT.
router.use(protect);
// Resolve + verify the selected business (scopes every query to that business)
router.use(attachBusinessScope);

router.get('/', controller.list);
router.post('/', controller.create);
router.get('/:id', controller.show);
router.put('/:id', controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
