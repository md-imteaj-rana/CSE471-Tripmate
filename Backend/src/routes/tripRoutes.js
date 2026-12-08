import { Router } from 'express';
import { createTrip, getTripById, getTrips } from '../controllers/tripController.js';

const router = Router();

router.get('/', getTrips);
router.post('/', createTrip);
router.get('/:tripId', getTripById);

export default router;
