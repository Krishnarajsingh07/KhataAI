const express = require('express');
const router = express.Router();
const protect = require('../middleware/protect');
const { attachBusinessScope } = require('../middleware/businessScope');
const { createRateLimiter } = require('../middleware/rateLimiter');
const {
  createDocument,
  getDocuments,
  getDocumentById,
  getDocumentContent,
  updateDocument,
  deleteDocument,
} = require('../controllers/documentController');

// Uploads are heavier than normal writes — keep a tighter budget.
const documentWriteLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 30 });

router.use(protect);
router.use(attachBusinessScope);

router.route('/')
  .get(getDocuments)
  .post(documentWriteLimiter, createDocument);

router.get('/:id/content', getDocumentContent);

router.route('/:id')
  .get(getDocumentById)
  .patch(documentWriteLimiter, updateDocument)
  .delete(documentWriteLimiter, deleteDocument);

module.exports = router;
