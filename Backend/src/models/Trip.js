import mongoose from 'mongoose';

// Base Trip model (Member 2 - F5: Trip Creation)
// Shared by all team members — later features add fields here instead of making new Trip models.
const tripSchema = new mongoose.Schema(
  {
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    coverImageUrl: {
      type: String,
      default: '',
    },
    tripType: {
      type: String,
      enum: ['leisure', 'beach', 'hill', 'adventure', 'cultural', 'study', 'other'],
      default: 'leisure',
    },
    destination: {
      name: {
        type: String,
        required: true,
        trim: true,
      },
      country: {
        type: String,
        default: 'Bangladesh',
        trim: true,
      },
    },
    startAt: {
      type: Date,
      required: true,
    },
    endAt: {
      type: Date,
      required: true,
    },
    registrationDeadline: {
      type: Date,
      required: true,
    },
    maxParticipants: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: ['draft', 'upcoming', 'ongoing', 'completed', 'cancelled'],
      default: 'draft',
    },
    registrationOpen: {
      type: Boolean,
      default: true,
    },
    rules: {
      type: [String],
      default: [],
    },
    transportPreview: {
      mode: { type: String, default: '', trim: true },
      summary: { type: String, default: '', trim: true },
    },
    accommodationPreview: {
      type: { type: String, default: '', trim: true },
      summary: { type: String, default: '', trim: true },
    },
    // Shared placeholder for Member 4 (F13: Budget Calculator)
    budget: {
      currency: { type: String, default: 'BDT' },
      items: { type: Array, default: [] },
      estimatedTotal: { type: Number, default: 0 },
      estimatedPerPerson: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

const Trip = mongoose.model('Trip', tripSchema);

export default Trip;
