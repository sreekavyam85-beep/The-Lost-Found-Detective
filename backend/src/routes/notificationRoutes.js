import { Router } from 'express';
import {
  listNotifications,
  markNotificationRead,
  markAllRead,
  createStreamTicket,
  streamEvents
} from '../controllers/notificationController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', requireAuth, listNotifications);
router.patch('/read-all', requireAuth, markAllRead);
router.patch('/:id/read', requireAuth, markNotificationRead);
router.post('/stream-ticket', requireAuth, createStreamTicket);
router.get('/stream', streamEvents);

export default router;
