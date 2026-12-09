import { Router } from 'express';
import { getMatchesForItem, dismissMatch, resolveDuplicateCluster } from '../controllers/matchController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/item/:itemId', requireAuth, getMatchesForItem);
router.post('/:matchId/dismiss', requireAuth, dismissMatch);
router.post('/duplicates/:clusterId/resolve', requireAuth, resolveDuplicateCluster);

export default router;
