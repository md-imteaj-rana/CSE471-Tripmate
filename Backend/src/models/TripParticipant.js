import mongoose from 'mongoose';

const tripParticipantSchema = new mongoose.Schema(
  {
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'withdrawn'],
      default: 'pending',
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    decidedAt: {
      type: Date,
      default: null,
    },
    decidedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    withdrawnAt: {
      type: Date,
      default: null,
    },
    // Member 4 (F14): one-way Google Calendar link. We store only the created event reference.
    calendarEventId: {
      type: String,
      default: null,
    },
    calendarEventLink: {
      type: String,
      default: null,
    },
    calendarAddedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

tripParticipantSchema.index({ tripId: 1, userId: 1 }, { unique: true });
tripParticipantSchema.index({ userId: 1, status: 1 });
tripParticipantSchema.index({ tripId: 1, status: 1 });

const TripParticipant = mongoose.model('TripParticipant', tripParticipantSchema, 'tripParticipants');

export default TripParticipant;
