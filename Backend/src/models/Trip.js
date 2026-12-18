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
      address: { type: String, trim: true, maxlength: 500 },
      latitude: {
        type: Number, min: -90, max: 90,
        required() { return this.destination?.longitude != null; },
      },
      longitude: {
        type: Number, min: -180, max: 180,
        required() { return this.destination?.latitude != null; },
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
    // Private logistics: returned only to the host and accepted participants (F14 - Member 4 display).
    privateDetails: {
      transport: {
        mode: { type: String, default: '', trim: true },
        departureCity: { type: String, default: '', trim: true },
        departureAt: { type: Date, default: null },
        meetingPoint: { type: String, default: '', trim: true },
        returnAt: { type: Date, default: null },
        note: { type: String, default: '', trim: true, maxlength: 1000 },
      },
      accommodation: {
        name: { type: String, default: '', trim: true },
        location: { type: String, default: '', trim: true },
        checkInAt: { type: Date, default: null },
        checkOutAt: { type: Date, default: null },
        roomType: { type: String, default: '', trim: true },
        note: { type: String, default: '', trim: true, maxlength: 1000 },
      },
      paymentInstructions: { type: String, default: '', trim: true, maxlength: 1000 },
    },
    // Day-by-day plan (shape from the shared contract; Member 2 owns editing in F7).
    itinerary: {
      type: [
        {
          _id: false,
          date: { type: Date, default: null },
          dayLabel: { type: String, default: '', trim: true },
          activities: {
            type: [
              {
                _id: false,
                title: { type: String, required: true, trim: true },
                startTime: { type: String, default: '', trim: true },
                location: { type: String, default: '', trim: true },
                notes: { type: String, default: '', trim: true },
              },
            ],
            default: [],
          },
        },
      ],
      default: [],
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
