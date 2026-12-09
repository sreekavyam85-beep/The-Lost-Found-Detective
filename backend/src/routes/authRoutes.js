import { Router } from 'express';
import { register, login, getMe, updatePreferences } from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.get('/me', requireAuth, getMe);
router.get('/profile', requireAuth, getMe);
router.patch('/preferences', requireAuth, updatePreferences);

export default router;
