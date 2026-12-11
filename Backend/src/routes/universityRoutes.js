import { Router } from 'express';
import { getUniversities } from '../controllers/authController.js';
import University from '../models/University.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', getUniversities);

// Admin-only endpoint to add an approved university domain (RBAC example for shared foundation)
router.post('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { name, shortName, emailDomains } = req.body || {};
    if (!name?.trim() || !shortName?.trim() || !Array.isArray(emailDomains) || emailDomains.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'University name, shortName, and at least one email domain are required.',
      });
    }

    const university = await University.create({
      name: name.trim(),
      shortName: shortName.trim(),
      emailDomains,
    });

    res.status(201).json({ success: true, data: university });
  } catch (error) {
    next(error);
  }
});

export default router;
