import mongoose from 'mongoose';

// Member 4 (F16): one review of a host by one accepted participant for one completed trip.
const tripReviewSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true },
    reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    hostId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
    comment: { type: String, default: '', trim: true, maxlength: 1000 },
    status: { type: String, enum: ['valid', 'hidden'], default: 'valid' },
  },
  { timestamps: true }
);

tripReviewSchema.index({ tripId: 1, reviewerId: 1 }, { unique: true });
tripReviewSchema.index({ hostId: 1 });

export default mongoose.model('TripReview', tripReviewSchema, 'tripReviews');
