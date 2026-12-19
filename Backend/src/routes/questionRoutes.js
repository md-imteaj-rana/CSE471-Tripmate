import { Router } from 'express';
import {
  askQuestion,
  deleteQuestion,
  getTripQuestions,
  replyToQuestion,
} from '../controllers/questionController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router({ mergeParams: true });

// Public Trip Q&A (Member 3 - F11), mounted at /api/trips/:tripId/questions
router.get('/', requireAuth, requireRole('student', 'admin'), getTripQuestions);
router.post('/', requireAuth, requireRole('student'), askQuestion);
router.post('/:questionId/replies', requireAuth, requireRole('student', 'admin'), replyToQuestion);
router.delete('/:questionId', requireAuth, requireRole('student', 'admin'), deleteQuestion);

export default router;
