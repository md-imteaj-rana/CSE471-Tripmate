import mongoose from 'mongoose';
import Trip from '../models/Trip.js';
import { BUDGET_CATEGORIES, buildBudget, getBreakdown } from '../utils/budgetCalculator.js';
import { emitTripsChanged } from '../config/socket.js';

function budgetResponse(trip) {
  return {
    tripId: trip._id,
    maxParticipants: trip.maxParticipants,
    categories: BUDGET_CATEGORIES,
    budget: trip.budget,
    breakdown: getBreakdown(trip.budget, trip.maxParticipants),
  };
}

// GET /api/trips/:tripId/budget — budget with calculated totals and category breakdown
export async function getTripBudget(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    }

    const trip = await Trip.findById(tripId);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const isHost = req.user && String(trip.hostId) === String(req.user._id);
    const isAdmin = req.user?.role === 'admin';
    if (trip.status === 'draft' && !isHost && !isAdmin) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    res.status(200).json({ success: true, data: budgetResponse(trip) });
  } catch (error) {
    next(error);
  }
}

// POST /api/budget/calculate — preview calculation without saving { budget, maxParticipants }
export function calculateBudget(req, res) {
  const { budget, maxParticipants } = req.body || {};
  const result = buildBudget(budget, maxParticipants);
  if (result.error) {
    return res.status(400).json({ success: false, message: result.error });
  }
  res.status(200).json({
    success: true,
    data: { budget: result.budget, breakdown: result.breakdown },
  });
}

// PUT /api/trips/:tripId/budget — host saves the budget; backend calculates the totals
export async function saveTripBudget(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    }

    const trip = await Trip.findById(tripId);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    // Only the host may change the budget
    if (String(trip.hostId) !== String(req.user._id)) {
      return res
        .status(403)
        .json({ success: false, message: 'Only the trip host can edit the budget.' });
    }

    if (['completed', 'cancelled'].includes(trip.status)) {
      return res.status(409).json({
        success: false,
        message: `The budget of a ${trip.status} trip can no longer be edited.`,
      });
    }

    const result = buildBudget(req.body?.budget ?? req.body, trip.maxParticipants);
    if (result.error) {
      return res.status(400).json({ success: false, message: result.error });
    }

    trip.budget = result.budget;
    await trip.save();

    emitTripsChanged({ action: 'budget_updated', tripId: String(trip._id) });

    res.status(200).json({
      success: true,
      message: 'Budget saved successfully!',
      data: budgetResponse(trip),
    });
  } catch (error) {
    next(error);
  }
}

