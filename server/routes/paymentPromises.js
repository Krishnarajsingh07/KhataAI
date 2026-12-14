const express = require('express');
const protect = require('../middleware/protect');
const controller = require('../controllers/paymentPromiseController');

const router = express.Router();

// All payment promise routes require a valid JWT.
router.use(protect);

router.get('/', controller.index);
router.post('/', controller.create);
router.get('/summary', controller.summary);
router.get('/:id', controller.show);
router.patch('/:id', controller.update);
router.post('/:id/notes', controller.addNote);
router.delete('/:id', controller.destroy);

module.exports = router;
