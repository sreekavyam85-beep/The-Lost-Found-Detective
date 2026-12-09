import { Router } from 'express';
import {
  createFoundItem,
  listPublicFoundItems,
  listMyFoundItems,
  getFoundItemById,
  updateFoundItem,
  deleteFoundItem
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

router.post('/', requireAuth, uploadImages, createFoundItem);
router.get('/', optionalAuth, listPublicFoundItems);
router.get('/my-reports', requireAuth, listMyFoundItems);
router.get('/:id', optionalAuth, getFoundItemById);
router.put('/:id', requireAuth, uploadImages, updateFoundItem);
router.delete('/:id', requireAuth, deleteFoundItem);

export default router;
