// Member 4 (F16): host rating summary and Travel Guide badge calculation.
import Trip from '../models/Trip.js';
import TripReview from '../models/TripReview.js';
import User from '../models/User.js';

export const BADGE_MIN_COMPLETED_TRIPS = 10;
export const BADGE_MIN_AVERAGE = 3.5;

// Pure rule so it is easy to test: >= 10 completed hosted trips AND average >= 3.5.
export function qualifiesForTravelGuide(completedHostedTrips, averageRating) {
  return completedHostedTrips >= BADGE_MIN_COMPLETED_TRIPS && averageRating >= BADGE_MIN_AVERAGE;
}

export async function recalculateHostReputation(hostId) {
  const [agg] = await TripReview.aggregate([
    { $match: { hostId, status: 'valid' } },
    { $group: { _id: '$hostId', average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const average = agg ? Math.round(agg.average * 10) / 10 : 0;
  const reviewCount = agg ? agg.count : 0;
  const completedHostedTrips = await Trip.countDocuments({ hostId, status: 'completed' });
  const earned = qualifiesForTravelGuide(completedHostedTrips, average);

  const host = await User.findById(hostId);
  if (!host) return null;
  host.ratingSummary = { average, reviewCount };
  host.travelGuideBadge = {
    earned,
    earnedAt: earned ? host.travelGuideBadge?.earnedAt || new Date() : null,
  };
  await host.save();
  return { average, reviewCount, completedHostedTrips, earned };
}
