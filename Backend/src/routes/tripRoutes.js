import { Router } from 'express';
import { searchDestinations } from '../controllers/destinationController.js';
import { getTripWeather } from '../controllers/weatherController.js';
import {
  cancelTrip,
  createTrip,
  getTripById,
  getTrips,
  publishTrip,
  toggleTripRegistration,
  updateTrip,
  updateTripStatus,
} from '../controllers/tripController.js';
import {
  calculateBudget,
  getTripBudget,
  saveTripBudget,
} from '../controllers/budgetController.js';
import {
  getTripItinerary,
  saveTripItinerary,
} from '../controllers/itineraryController.js';
import { checkTripHolidays } from '../controllers/holidayController.js';
import { getTripPayments, updateAttendeePayment } from '../controllers/paymentController.js';
import { getTripReviews, submitTripReview } from '../controllers/reviewController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

// Protected routes: require authenticated active user (student or admin)
router.get('/', requireAuth, requireRole('student', 'admin'), getTrips);
router.post('/', requireAuth, requireRole('student', 'admin'), createTrip);
router.get('/destinations', requireAuth, requireRole('student', 'admin'), searchDestinations);
router.get('/:tripId/weather', requireAuth, requireRole('student', 'admin'), getTripWeather);

// Trip Date & Holiday Checker (Member 2 - F8)
router.get('/holidays/check', requireAuth, requireRole('student', 'admin'), checkTripHolidays);

// Budget & Expense Calculator (Member 4 - F13)
router.post('/budget/calculate', requireAuth, requireRole('student', 'admin'), calculateBudget);
router.get('/:tripId/budget', requireAuth, requireRole('student', 'admin'), getTripBudget);
router.put('/:tripId/budget', requireAuth, requireRole('student', 'admin'), saveTripBudget);

// Manual Payment Tracking (Member 4 - F15)
router.get('/:tripId/payments', requireAuth, requireRole('student', 'admin'), getTripPayments);
router.put('/:tripId/payments/:userId', requireAuth, requireRole('student', 'admin'), updateAttendeePayment);

// Reviews, Ratings and Travel Guide Badge (Member 4 - F16)
router.get('/:tripId/reviews', requireAuth, requireRole('student', 'admin'), getTripReviews);
router.post('/:tripId/reviews', requireAuth, requireRole('student', 'admin'), submitTripReview);

// Collaborative Trip Itinerary Management (Member 2 - F7)
router.get('/:tripId/itinerary', requireAuth, requireRole('student', 'admin'), getTripItinerary);
router.put('/:tripId/itinerary', requireAuth, requireRole('student', 'admin'), saveTripItinerary);

// Trip Management (Member 2 - F6) — Host-only lifecycle & edit actions
router.put('/:tripId', requireAuth, requireRole('student', 'admin'), updateTrip);
router.patch('/:tripId/publish', requireAuth, requireRole('student', 'admin'), publishTrip);
router.patch(
  '/:tripId/registration',
  requireAuth,
  requireRole('student', 'admin'),
  toggleTripRegistration
);
router.patch('/:tripId/status', requireAuth, requireRole('student', 'admin'), updateTripStatus);
router.patch('/:tripId/cancel', requireAuth, requireRole('student', 'admin'), cancelTrip);

router.get('/:tripId', requireAuth, requireRole('student', 'admin'), getTripById);

export default router;
