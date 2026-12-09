import { Router } from 'express';
import { getDashboardSummary } from '../controllers/lostFoundController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/summary', requireAuth, getDashboardSummary);

export default router;
