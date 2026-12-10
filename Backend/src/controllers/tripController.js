import mongoose from 'mongoose';
import Trip from '../models/Trip.js';
import { buildBudget } from '../utils/budgetCalculator.js';

// Temporary default host ID until shared login is added later by the team
const DEFAULT_HOST_ID = new mongoose.Types.ObjectId('660000000000000000000001');

// POST /api/trips — Create and save a draft or published (upcoming) trip
export async function createTrip(req, res, next) {
  try {
    const {
      title,
      description,
      coverImageUrl,
      tripType,
      destination,
      startAt,
      endAt,
      registrationDeadline,
      maxParticipants,
      status = 'draft',
      rules = [],
      transportPreview = {},
      accommodationPreview = {},
      budget,
    } = req.body;

    // 1. Check required fields
    const destinationName =
      typeof destination === 'string' ? destination.trim() : destination?.name?.trim();

    if (
      !title?.trim() ||
      !description?.trim() ||
      !destinationName ||
      !startAt ||
      !endAt ||
      !registrationDeadline ||
      !maxParticipants
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please fill in all required fields.',
      });
    }

    // 2. Validate dates and capacity
    const startDate = new Date(startAt);
    const endDate = new Date(endAt);
    const deadlineDate = new Date(registrationDeadline);
    const capacity = Number(maxParticipants);

    if (endDate < startDate) {
      return res.status(400).json({
        success: false,
        message: 'End date must be on or after the start date.',
      });
    }

    if (deadlineDate > startDate) {
      return res.status(400).json({
        success: false,
        message: 'Registration deadline must be on or before the start date.',
      });
    }

    if (!Number.isInteger(capacity) || capacity < 1) {
      return res.status(400).json({
        success: false,
        message: 'Max capacity must be a whole number of at least 1.',
      });
    }

    // Optional budget (F13): validate and calculate totals on the backend
    let calculatedBudget;
    if (budget) {
      const budgetResult = buildBudget(budget, capacity);
      if (budgetResult.error) {
        return res.status(400).json({ success: false, message: budgetResult.error });
      }
      calculatedBudget = budgetResult.budget;
    }

    const hostId = req.user?._id || DEFAULT_HOST_ID;
    const tripStatus = status === 'upcoming' ? 'upcoming' : 'draft';

    // 3. Before publishing, make sure the host has no overlapping upcoming/ongoing trip
    if (tripStatus === 'upcoming') {
      const overlappingTrip = await Trip.findOne({
        hostId,
        status: { $in: ['upcoming', 'ongoing'] },
        startAt: { $lte: endDate },
        endAt: { $gte: startDate },
      });

      if (overlappingTrip) {
        return res.status(409).json({
          success: false,
          message: `You already have an overlapping trip ("${overlappingTrip.title}") on these dates.`,
        });
      }
    }

    // 4. Save the new trip in MongoDB
    const cleanRules = Array.isArray(rules)
      ? rules.map((r) => String(r).trim()).filter(Boolean)
      : [];

    const newTrip = await Trip.create({
      hostId,
      title: title.trim(),
      description: description.trim(),
      coverImageUrl: coverImageUrl || '',
      tripType: tripType || 'leisure',
      destination: {
        name: destinationName,
        country: destination?.country || 'Bangladesh',
      },
      startAt: startDate,
      endAt: endDate,
      registrationDeadline: deadlineDate,
      maxParticipants: capacity,
      status: tripStatus,
      rules: cleanRules,
      transportPreview: {
        mode: transportPreview.mode || '',
        summary: transportPreview.summary || '',
      },
      accommodationPreview: {
        type: accommodationPreview.type || '',
        summary: accommodationPreview.summary || '',
      },
      ...(calculatedBudget && { budget: calculatedBudget }),
    });

    res.status(201).json({
      success: true,
      message:
        tripStatus === 'upcoming'
          ? 'Trip published successfully!'
          : 'Trip saved as draft!',
      data: newTrip,
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/trips — Retrieve saved trips from MongoDB
export async function getTrips(req, res, next) {
  try {
    const filter = {};
    if (req.query.status) {
      filter.status = req.query.status;
    }

    const trips = await Trip.find(filter).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: trips,
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/trips/:tripId — Retrieve one trip by ID
export async function getTripById(req, res, next) {
  try {
    const { tripId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    }

    const trip = await Trip.findById(tripId);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    res.status(200).json({
      success: true,
      data: trip,
    });
  } catch (error) {
    next(error);
  }
}
