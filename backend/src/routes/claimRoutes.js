import { Router } from 'express';
import {
  createClaim,
  listMyClaims,
  getClaimById,
  submitVerification,
  decideClaim,
  postClaimMessage,
  scheduleHandover,
  confirmHandover,
  updateRecoveryStatus
} from '../controllers/claimController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { createUploadMiddleware, rejectInvalidUpload } from '../config/multer.js';
import { aiWriteLimiter } from '../middleware/rateLimiter.js';

const router = Router();
const upload = createUploadMiddleware();

router.get('/mine', requireAuth, listMyClaims);
router.post('/', requireAuth, aiWriteLimiter, createClaim);
router.get('/:id', requireAuth, getClaimById);
router.post('/:id/verify', requireAuth, aiWriteLimiter, upload.single('proof'), rejectInvalidUpload, submitVerification);
router.post('/:id/decision', requireAuth, decideClaim);
router.post('/:id/messages', requireAuth, postClaimMessage);
router.post('/:id/handover/schedule', requireAuth, scheduleHandover);
router.post('/:id/handover/confirm', requireAuth, confirmHandover);
router.patch('/:id/recovery-status', requireAuth, updateRecoveryStatus);

export default router;
