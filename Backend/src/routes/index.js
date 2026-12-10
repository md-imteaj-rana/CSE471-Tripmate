import { Router } from 'express';
import { getDbStatus } from '../config/db.js';
import tripRoutes from './tripRoutes.js';

const router = Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'TripMate API is running',
    database: getDbStatus(),
    timestamp: new Date().toISOString(),
  });
});

router.use('/trips', tripRoutes);

export default router;
