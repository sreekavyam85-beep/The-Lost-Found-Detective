import { Router } from 'express';
import { investigateQuery } from '../controllers/detectiveController.js';
import { optionalAuth } from '../middleware/authMiddleware.js';
import { createUploadMiddleware, rejectInvalidUpload } from '../config/multer.js';
import { aiWriteLimiter } from '../middleware/rateLimiter.js';

const router = Router();
const upload = createUploadMiddleware();

router.post('/investigate', optionalAuth, aiWriteLimiter, upload.single('image'), rejectInvalidUpload, investigateQuery);

export default router;
