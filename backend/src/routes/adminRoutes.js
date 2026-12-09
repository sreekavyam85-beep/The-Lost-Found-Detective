import { Router } from 'express';
import {
  listModeratorQueue,
  listUsers,
  updateUserAdmin,
  listAllReportsAdmin,
  moderateReport,
  getInvestigationRun
} from '../controllers/adminController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';

const router = Router();
const guard = [requireAuth, requireRole('moderator', 'admin')];

router.get('/queue', ...guard, listModeratorQueue);
router.get('/overview', ...guard, listModeratorQueue);
router.get('/users', ...guard, listUsers);
router.patch('/users/:id', ...guard, updateUserAdmin);
router.get('/reports', ...guard, listAllReportsAdmin);
router.patch('/reports/:id/moderate', ...guard, moderateReport);
router.get('/investigations/:runId', ...guard, getInvestigationRun);

export default router;
