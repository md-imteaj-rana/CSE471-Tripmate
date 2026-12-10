import crypto from 'crypto';
import University from '../models/University.js';
import User from '../models/User.js';

function serializeUser(user) {
  return {
    _id: user._id,
    publicUserId: user.publicUserId,
    username: user.username,
    email: user.email,
    role: user.role,
    accountStatus: user.accountStatus,
    emailVerifiedAt: user.emailVerifiedAt,
    university: user.universityId
      ? {
          _id: user.universityId._id || user.universityId,
          name: user.universityId.name,
          shortName: user.universityId.shortName,
        }
      : null,
    profile: user.profile,
    ratingSummary: user.ratingSummary,
    travelGuideBadge: user.travelGuideBadge,
    createdAt: user.createdAt,
  };
}

async function findUniversityByEmail(email) {
  const domain = String(email || '').split('@')[1]?.trim().toLowerCase();
  if (!domain) return null;
  return University.findOne({ isActive: true, emailDomains: domain });
}

async function generateUniqueUsername(baseRaw, email) {
  const candidateBase = String(baseRaw || email.split('@')[0] || 'traveler')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20) || 'traveler';

  let candidate = candidateBase;
  let suffix = 1;
  while (await User.exists({ username: candidate })) {
    candidate = `${candidateBase}${suffix}`;
    suffix += 1;
  }
  return candidate;
}

// POST /api/auth/sync — Persist or sync Firebase user into MongoDB with server-managed role
export async function syncUser(req, res, next) {
  try {
    const decoded = req.firebaseUser;
    const normalizedEmail = decoded.email?.toLowerCase().trim();

    if (!normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: 'Authenticated Firebase account must include an email address.',
      });
    }

    const { displayName, username, department } = req.body || {};

    let user = await User.findOne({
      $or: [{ firebaseUid: decoded.uid }, { email: normalizedEmail }],
    }).populate('universityId', 'name shortName emailDomains');

    if (user) {
      if (user.accountStatus === 'suspended') {
        return res.status(403).json({
          success: false,
          message: 'Your account is suspended. Contact an administrator.',
        });
      }

      let changed = false;
      if (!user.firebaseUid) {
        user.firebaseUid = decoded.uid;
        changed = true;
      }
      if (decoded.email_verified && !user.emailVerifiedAt) {
        user.emailVerifiedAt = new Date();
        changed = true;
      }
      if (!user.universityId) {
        const matchedUni = await findUniversityByEmail(normalizedEmail);
        if (matchedUni) {
          user.universityId = matchedUni._id;
          changed = true;
        }
      }
      if (changed) {
        await user.save();
        await user.populate('universityId', 'name shortName emailDomains');
      }

      return res.status(200).json({
        success: true,
        data: serializeUser(user),
      });
    }

    // First-time registration/login: match university email domain and assign default 'student' role
    const matchedUniversity = await findUniversityByEmail(normalizedEmail);
    const cleanDisplayName =
      String(displayName || decoded.name || normalizedEmail.split('@')[0]).trim() || 'TripMate Student';
    const uniqueUsername = await generateUniqueUsername(username || cleanDisplayName, normalizedEmail);
    const publicUserId = `TM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const created = await User.create({
      firebaseUid: decoded.uid,
      publicUserId,
      username: uniqueUsername,
      email: normalizedEmail,
      universityId: matchedUniversity?._id || null,
      role: 'student',
      emailVerifiedAt: decoded.email_verified ? new Date() : null,
      accountStatus: 'active',
      profile: {
        displayName: cleanDisplayName,
        avatarUrl: decoded.picture || '',
        department: String(department || '').trim(),
        bio: '',
        travelInterests: [],
      },
    });

    await created.populate('universityId', 'name shortName emailDomains');

    return res.status(201).json({
      success: true,
      message: 'User profile saved to MongoDB.',
      data: serializeUser(created),
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/users/me — Return authenticated user summary from MongoDB
export function getMe(req, res) {
  res.status(200).json({
    success: true,
    data: serializeUser(req.user),
  });
}

// PATCH /api/users/me — Update own non-privileged profile fields
export async function updateMyProfile(req, res, next) {
  try {
    const { displayName, department, bio } = req.body || {};

    if (displayName !== undefined) {
      const cleanName = String(displayName).trim();
      if (!cleanName) {
        return res.status(400).json({ success: false, message: 'Display name cannot be empty.' });
      }
      req.user.profile.displayName = cleanName;
    }

    if (department !== undefined) {
      req.user.profile.department = String(department).trim();
    }

    if (bio !== undefined) {
      req.user.profile.bio = String(bio).trim().slice(0, 500);
    }

    await req.user.save();

    res.status(200).json({
      success: true,
      message: 'Profile updated.',
      data: serializeUser(req.user),
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/universities — Public list of approved universities and domains for signup
export async function getUniversities(req, res, next) {
  try {
    const universities = await University.find({ isActive: true })
      .select('name shortName emailDomains')
      .sort({ name: 1 });

    res.status(200).json({
      success: true,
      data: universities,
    });
  } catch (error) {
    next(error);
  }
}
