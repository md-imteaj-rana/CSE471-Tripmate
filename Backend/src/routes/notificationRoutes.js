import { Router } from 'express';
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../controllers/notificationController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// In-app notifications (Member 3 - F11)
router.get('/', requireAuth, requireRole('student', 'admin'), getMyNotifications);
router.patch('/read-all', requireAuth, requireRole('student', 'admin'), markAllNotificationsRead);
router.patch('/:notificationId/read', requireAuth, requireRole('student', 'admin'), markNotificationRead);

export default router;
