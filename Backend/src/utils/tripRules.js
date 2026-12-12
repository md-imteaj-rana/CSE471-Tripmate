import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';

export function isRegistrationOpen(trip, now = new Date()) {
  const deadlineEnd = new Date(trip.registrationDeadline);
  deadlineEnd.setHours(23, 59, 59, 999);
  return trip.status === 'upcoming' && trip.registrationOpen !== false && now <= deadlineEnd;
}

export function countAccepted(tripId) {
  return TripParticipant.countDocuments({ tripId, status: 'accepted' });
}

export async function findScheduleConflict(userId, trip) {
  const overlapping = {
    status: { $in: ['upcoming', 'ongoing'] },
    startAt: { $lte: trip.endAt },
    endAt: { $gte: trip.startAt },
  };

  const hostedTrip = await Trip.findOne({
    _id: { $ne: trip._id },
    hostId: userId,
    ...overlapping,
  }).select('title');

  if (hostedTrip) return hostedTrip;

  const joinedTripIds = await TripParticipant.find({
    userId,
    status: 'accepted',
    tripId: { $ne: trip._id },
  }).distinct('tripId');

  if (joinedTripIds.length === 0) return null;

  return Trip.findOne({
    _id: { $in: joinedTripIds },
    ...overlapping,
  }).select('title');
}
