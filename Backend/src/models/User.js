import mongoose from 'mongoose';

// Shared User model: accounts for students (who can browse, join, and host) and admins.
const userSchema = new mongoose.Schema(
  {
    firebaseUid: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    publicUserId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    universityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'University',
      default: null,
    },
    role: {
      type: String,
      enum: ['student', 'admin'],
      default: 'student',
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
    },
    profile: {
      displayName: { type: String, required: true, trim: true },
      avatarUrl: { type: String, default: '', trim: true },
      department: { type: String, default: '', trim: true },
      bio: { type: String, default: '', trim: true, maxlength: 500 },
      travelInterests: { type: [String], default: [] },
    },
    ratingSummary: {
      average: { type: Number, default: 0 },
      reviewCount: { type: Number, default: 0 },
    },
    travelGuideBadge: {
      earned: { type: Boolean, default: false },
      earnedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

const User = mongoose.model('User', userSchema);

export default User;
