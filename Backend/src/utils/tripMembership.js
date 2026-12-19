import mongoose from 'mongoose';
import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';

export async function getTripMembership(tripId, userId) {
  if (!mongoose.Types.ObjectId.isValid(String(tripId)) || !userId) return null;

  const trip = await Trip.findById(tripId).select('title hostId status startAt endAt destination');
  if (!trip || trip.status === 'draft') return null;

  if (String(trip.hostId) === String(userId)) {
    return { trip, role: 'host' };
  }

  const accepted = await TripParticipant.exists({ tripId: trip._id, userId, status: 'accepted' });
  return accepted ? { trip, role: 'participant' } : null;
}
