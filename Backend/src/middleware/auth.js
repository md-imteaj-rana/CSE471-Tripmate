import { verifyFirebaseToken } from '../config/firebase.js';
import User from '../models/User.js';

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function tokenVerificationFailure(res, error) {
  const code = error?.code || error?.name || 'TOKEN_VERIFICATION_FAILED';
  console.warn('Firebase ID token verification failed:', code);
  return res.status(401).json({
    success: false,
    code,
    message: 'Invalid or expired authentication session. Please log in again.',
  });
}

/**
 * Verifies the Firebase ID token from Authorization: Bearer <token>
 * and attaches decoded claims to req.firebaseUser.
 */
export async function verifyTokenOnly(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in.',
      });
    }

    const decoded = await verifyFirebaseToken(token);
    req.firebaseUser = decoded;
    next();
  } catch (error) {
    return tokenVerificationFailure(res, error);
  }
}

/**
 * Requires a valid Firebase token AND an active MongoDB User record.
 * Populates req.user from MongoDB so controllers derive identity and role server-side.
 */
export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in.',
      });
    }

    const decoded = await verifyFirebaseToken(token);
    req.firebaseUser = decoded;

    const normalizedEmail = decoded.email?.toLowerCase().trim();
    let user = await User.findOne({ firebaseUid: decoded.uid }).populate(
      'universityId',
      'name shortName emailDomains'
    );

    if (!user && normalizedEmail) {
      user = await User.findOne({ email: normalizedEmail }).populate(
        'universityId',
        'name shortName emailDomains'
      );
      if (user && !user.firebaseUid) {
        user.firebaseUid = decoded.uid;
        await user.save();
      }
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        code: 'USER_NOT_SYNCED',
        message: 'User profile is not initialized in database yet.',
      });
    }

    if (user.accountStatus === 'suspended') {
      return res.status(403).json({
        success: false,
        message: 'Your account is suspended. Contact an administrator.',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return tokenVerificationFailure(res, error);
  }
}

/**
 * Enforces Role-Based Access Control (RBAC) using req.user.role from MongoDB.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }

    next();
  };
}
