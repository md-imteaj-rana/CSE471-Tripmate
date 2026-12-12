import mongoose from 'mongoose';

// Base Trip model (Member 2 - F5: Trip Creation)
// Shared by all team members — later features add fields here instead of making new Trip models.
const tripSchema = new mongoose.Schema(
  {
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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
    // Member 2 (F6: Trip Management) — kept separate from lifecycle status
    registrationClosedAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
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
    // Member 4 (F13: Budget Calculator) - embedded budget, no separate collection.
    // estimatedTotal / estimatedPerPerson are calculated by the backend (utils/budgetCalculator.js).
    budget: {
      currency: { type: String, default: 'BDT', uppercase: true, trim: true },
      items: {
        type: [
          {
            _id: false,
            category: {
              type: String,
              enum: ['transport', 'accommodation', 'food', 'activities', 'miscellaneous'],
              required: true,
            },
            description: { type: String, required: true, trim: true, maxlength: 200 },
            estimatedAmount: { type: Number, required: true, min: 0 },
          },
        ],
        default: [],
      },
      estimatedTotal: { type: Number, default: 0 },
      estimatedPerPerson: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

// Member 1 (F1: Trip Browsing, Search & Filtering) read indexes
tripSchema.index({ hostId: 1 });
tripSchema.index({ status: 1, startAt: 1 });
tripSchema.index({ 'destination.name': 1 });
tripSchema.index({ 'budget.estimatedPerPerson': 1 });

const Trip = mongoose.model('Trip', tripSchema);

export default Trip;
