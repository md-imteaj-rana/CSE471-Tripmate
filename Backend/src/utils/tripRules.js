import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';

export function getRegistrationEndsAt(trip) {
  const end = new Date(trip.registrationDeadline);
  end.setHours(24, 0, 0, 0);
  return end;
}

export function isRegistrationOpen(trip, now = new Date()) {
  // The closure timestamp may already exist in MongoDB before the F6 schema is merged.
  const closedAt = trip.registrationClosedAt ?? trip.get?.('registrationClosedAt');
  return (
    trip.status === 'upcoming' &&
    trip.registrationOpen !== false &&
    !closedAt &&
    now < getRegistrationEndsAt(trip)
  );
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
