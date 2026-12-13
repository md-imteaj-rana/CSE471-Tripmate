import { Router } from 'express';
import {
  addTripToCalendar,
  getMyTripDetails,
  getMyTrips,
} from '../controllers/myTripsController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// My Trips and Participant Information (Member 4 - F14)
router.get('/', requireAuth, requireRole('student', 'admin'), getMyTrips);
router.get('/:tripId', requireAuth, requireRole('student', 'admin'), getMyTripDetails);
router.post('/:tripId/calendar', requireAuth, requireRole('student', 'admin'), addTripToCalendar);

export default router;
