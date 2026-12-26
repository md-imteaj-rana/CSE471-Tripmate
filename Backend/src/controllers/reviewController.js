// Reviews, Ratings and Travel Guide Badge (Member 4 - F16)
import mongoose from 'mongoose';
import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';
import TripReview from '../models/TripReview.js';
import '../models/User.js';
import { emitTripsChanged } from '../config/socket.js';
import { recalculateHostReputation } from '../utils/reputation.js';

async function loadTrip(req, res) {
  const { tripId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(tripId)) {
    res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    return null;
  }
  const trip = await Trip.findById(tripId).select('hostId title status');
  if (!trip || trip.status === 'draft') {
    res.status(404).json({ success: false, message: 'Trip not found.' });
    return null;
  }
  return trip;
}

function formatReview(r) {
  return {
    _id: r._id,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt,
    reviewer: r.reviewerId?.profile?.displayName || 'TripMate Student',
  };
}

// GET /api/trips/:tripId/reviews — valid reviews + whether the current user may review
export async function getTripReviews(req, res, next) {
  try {
    const trip = await loadTrip(req, res);
    if (!trip) return;
    const reviews = await TripReview.find({ tripId: trip._id, status: 'valid' })
      .populate('reviewerId', 'profile.displayName')
      .sort({ createdAt: -1 });
    const mine = await TripReview.findOne({ tripId: trip._id, reviewerId: req.user._id });
    const accepted = await TripParticipant.exists({
      tripId: trip._id,
      userId: req.user._id,
      status: 'accepted',
    });
    const isHost = String(trip.hostId) === String(req.user._id);
    const completed = trip.status === 'completed';

    let canReview = false;
    let reason = '';
    if (isHost) reason = 'Hosts cannot review their own trip.';
    else if (!accepted) reason = 'Only accepted participants can review this trip.';
    else if (!completed) reason = 'Reviews open after the host marks the trip as completed.';
    else if (mine) reason = 'You have already reviewed this trip.';
    else canReview = true;

    res.status(200).json({
      success: true,
      data: {
        completed,
        canReview,
        reason,
        myReview: mine ? { rating: mine.rating, comment: mine.comment, createdAt: mine.createdAt } : null,
        reviews: reviews.map(formatReview),
      },
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/trips/:tripId/reviews — one 1-5 star review of the host
export async function submitTripReview(req, res, next) {
  try {
    const trip = await loadTrip(req, res);
    if (!trip) return;

    if (String(trip.hostId) === String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Hosts cannot review their own trip.' });
    }
    if (trip.status !== 'completed') {
      return res
        .status(400)
        .json({ success: false, message: 'You can only review a trip after it is completed.' });
    }
    const accepted = await TripParticipant.exists({
      tripId: trip._id,
      userId: req.user._id,
      status: 'accepted',
    });
    if (!accepted) {
      return res
        .status(403)
        .json({ success: false, message: 'Only accepted participants can review this trip.' });
    }

    const rating = Number(req.body?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be a whole number from 1 to 5.' });
    }
    const comment = String(req.body?.comment || '').trim().slice(0, 1000);

    try {
      await TripReview.create({
        tripId: trip._id,
        reviewerId: req.user._id,
        hostId: trip.hostId,
        rating,
        comment,
      });
    } catch (error) {
      if (error?.code === 11000) {
        return res
          .status(409)
          .json({ success: false, message: 'You have already reviewed this trip.' });
      }
      throw error;
    }

    const reputation = await recalculateHostReputation(trip.hostId);
    emitTripsChanged({ action: 'review-submitted', tripId: String(trip._id) });
    res.status(201).json({ success: true, message: 'Thank you! Your review was submitted.', data: reputation });
  } catch (error) {
    next(error);
  }
}
