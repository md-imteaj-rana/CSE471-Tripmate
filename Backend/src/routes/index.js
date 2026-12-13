import { Router } from 'express';
import { getDbStatus } from '../config/db.js';
import authRoutes from './authRoutes.js';
import joinRequestRoutes from './joinRequestRoutes.js';
import myTripsRoutes from './myTripsRoutes.js';
import tripRoutes from './tripRoutes.js';
import universityRoutes from './universityRoutes.js';

const router = Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'TripMate API is running',
    database: getDbStatus(),
    timestamp: new Date().toISOString(),
  });
});

router.use('/', authRoutes);
router.use('/universities', universityRoutes);
router.use('/trips', tripRoutes);
router.use('/join-requests', joinRequestRoutes);
router.use('/my-trips', myTripsRoutes);

export default router;
