const express = require('express');
const protect = require('../middleware/protect');
const controller = require('../controllers/callController');

const router = express.Router();

// All call routes require a valid JWT.
router.use(protect);

router.post('/initiate', controller.initiate);
router.get('/history', controller.history);
router.get('/:id', controller.getCallDetails);
router.post('/:id/cancel', controller.cancel);

module.exports = router;
