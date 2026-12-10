import { Router } from 'express';
import { getMe, syncUser, updateMyProfile } from '../controllers/authController.js';
import { requireAuth, verifyTokenOnly } from '../middleware/auth.js';

const router = Router();

router.post('/auth/sync', verifyTokenOnly, syncUser);
router.get('/users/me', requireAuth, getMe);
router.patch('/users/me', requireAuth, updateMyProfile);

export default router;
