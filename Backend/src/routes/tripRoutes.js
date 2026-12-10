import { Router } from 'express';
import { createTrip, getTripById, getTrips } from '../controllers/tripController.js';
import {
  calculateBudget,
  getTripBudget,
  saveTripBudget,
} from '../controllers/budgetController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// Protected routes: require authenticated active user (student or admin)
router.get('/', requireAuth, requireRole('student', 'admin'), getTrips);
router.post('/', requireAuth, requireRole('student', 'admin'), createTrip);

// Budget & Expense Calculator (Member 4 - F13)
router.post('/budget/calculate', requireAuth, requireRole('student', 'admin'), calculateBudget);
router.get('/:tripId/budget', requireAuth, requireRole('student', 'admin'), getTripBudget);
router.put('/:tripId/budget', requireAuth, requireRole('student', 'admin'), saveTripBudget);

router.get('/:tripId', requireAuth, requireRole('student', 'admin'), getTripById);

export default router;
