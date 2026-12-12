import { Router } from 'express';
import {
  getMyRequests,
  requestToJoin,
  withdrawRequest,
} from '../controllers/joinRequestController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// Trip Join Request System (Member 3 - F9)
router.post('/', requireAuth, requireRole('student'), requestToJoin);
router.get('/mine', requireAuth, requireRole('student'), getMyRequests);
router.patch('/:requestId/withdraw', requireAuth, requireRole('student'), withdrawRequest);

export default router;
