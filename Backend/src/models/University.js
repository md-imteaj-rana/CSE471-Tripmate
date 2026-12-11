import mongoose from 'mongoose';

// Shared University model: keeps approved Bangladeshi universities and their email domains in MongoDB.
const universitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    shortName: {
      type: String,
      required: true,
      trim: true,
    },
    emailDomains: {
      type: [String],
      required: true,
      validate: {
        validator: (domains) => Array.isArray(domains) && domains.length > 0,
        message: 'At least one approved email domain is required.',
      },
      set: (domains) =>
        Array.isArray(domains)
          ? [...new Set(domains.map((d) => String(d).trim().toLowerCase()).filter(Boolean))]
          : [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

const University = mongoose.model('University', universitySchema);

export default University;
