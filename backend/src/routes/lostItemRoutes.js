import { Router } from 'express';
import {
  createLostItem,
  listPublicLostItems,
  listMyLostItems,
  getLostItemById,
  updateLostItem,
  deleteLostItem
} from '../controllers/lostFoundController.js';
import { requireAuth, optionalAuth } from '../middleware/authMiddleware.js';
import { createUploadMiddleware, rejectInvalidUpload } from '../config/multer.js';

const router = Router();
const upload = createUploadMiddleware();
const uploadImages = [
  upload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'images', maxCount: 4 }
  ]),
  rejectInvalidUpload
];

router.post('/', requireAuth, uploadImages, createLostItem);
router.get('/', optionalAuth, listPublicLostItems);
router.get('/my-reports', requireAuth, listMyLostItems);
router.get('/:id', optionalAuth, getLostItemById);
router.put('/:id', requireAuth, uploadImages, updateLostItem);
router.delete('/:id', requireAuth, deleteLostItem);

export default router;
