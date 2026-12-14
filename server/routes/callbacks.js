const express = require('express');
const protect = require('../middleware/protect');
const controller = require('../controllers/callbackScheduleController');

const router = express.Router();

// All callback schedule routes require a valid JWT.
router.use(protect);

router.get('/', controller.index);
router.post('/', controller.create);
router.get('/:id', controller.getDetails);
router.patch('/:id', controller.update);
router.post('/:id/reschedule', controller.reschedule);
router.delete('/:id', controller.cancel);

module.exports = router;
