import { Router } from 'express';
import {
  createItem,
  listPublicItems,
  listMyItems,
  getItemById,
  updateItemAndReinvestigate,
  reinvestigateItem,
  listSafeHubs
} from '../controllers/itemController.js';
import { requireAuth, optionalAuth } from '../middleware/authMiddleware.js';
import { createUploadMiddleware, rejectInvalidUpload } from '../config/multer.js';
import { aiWriteLimiter } from '../middleware/rateLimiter.js';

const router = Router();
const upload = createUploadMiddleware();

router.get('/safe-hubs', listSafeHubs);
router.get('/mine', requireAuth, listMyItems);
router.get('/', optionalAuth, listPublicItems);
router.post('/', requireAuth, aiWriteLimiter, upload.array('images', 4), rejectInvalidUpload, createItem);
router.get('/:id', optionalAuth, getItemById);
router.patch('/:id', requireAuth, aiWriteLimiter, updateItemAndReinvestigate);
router.post('/:id/reinvestigate', requireAuth, aiWriteLimiter, reinvestigateItem);

export default router;
