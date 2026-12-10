import { Router } from 'express';
import { createTrip, getTripById, getTrips } from '../controllers/tripController.js';
import {
  calculateBudget,
  getTripBudget,
  saveTripBudget,
} from '../controllers/budgetController.js';

const router = Router();

router.get('/', getTrips);
router.post('/', createTrip);

// Budget & Expense Calculator (Member 4 - F13)
router.post('/budget/calculate', calculateBudget);
router.get('/:tripId/budget', getTripBudget);
router.put('/:tripId/budget', saveTripBudget);

router.get('/:tripId', getTripById);

export default router;
