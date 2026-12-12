import { Router } from 'express';
import {
  acceptRequest,
  getHostRequests,
  rejectRequest,
} from '../controllers/hostRequestController.js';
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

// Host Join Request Management (Member 3 - F10)
router.get('/hosting', requireAuth, requireRole('student', 'admin'), getHostRequests);
router.patch('/:requestId/accept', requireAuth, requireRole('student', 'admin'), acceptRequest);
router.patch('/:requestId/reject', requireAuth, requireRole('student', 'admin'), rejectRequest);

export default router;
