import { Router } from 'express';
import { getMyChats, getTripMessages, sendTripMessage } from '../controllers/chatController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

// Private Trip Group Messaging (Member 3 - F12)
const chatRouter = Router();
chatRouter.get('/', requireAuth, requireRole('student', 'admin'), getMyChats);

export const tripMessageRouter = Router({ mergeParams: true });
tripMessageRouter.get('/', requireAuth, requireRole('student', 'admin'), getTripMessages);
tripMessageRouter.post('/', requireAuth, requireRole('student', 'admin'), sendTripMessage);

export default chatRouter;
