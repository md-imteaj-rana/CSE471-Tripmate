import mongoose from 'mongoose';

const tripMessageSchema = new mongoose.Schema(
  {
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
  },
  { timestamps: true }
);

tripMessageSchema.index({ tripId: 1, createdAt: -1 });

const TripMessage = mongoose.model('TripMessage', tripMessageSchema, 'tripMessages');

export default TripMessage;
