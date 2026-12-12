import mongoose from 'mongoose';
import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';
import '../models/User.js';
import '../models/University.js';
import { buildBudget } from '../utils/budgetCalculator.js';
import { emitTripsChanged } from '../config/socket.js';
import { getRegistrationEndsAt, isRegistrationOpen } from '../utils/tripRules.js';

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getStartOfToday() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

async function getAcceptedCountsByTripIds(tripIds) {
  if (!tripIds.length) return new Map();

  // A failed count must not advertise empty seats on either discovery or details.
  const rows = await TripParticipant.aggregate([
    { $match: { tripId: { $in: tripIds }, status: 'accepted' } },
    { $group: { _id: '$tripId', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

function formatHostSummary(hostDoc) {
  if (!hostDoc || typeof hostDoc !== 'object' || !hostDoc.profile) {
    return {
      _id: hostDoc ? String(hostDoc) : null,
      displayName: 'TripMate Student Host',
      username: 'host',
      avatarUrl: '',
      university: null,
      ratingSummary: { average: 0, reviewCount: 0 },
      travelGuideBadge: { earned: false },
      isVerified: false,
    };
  }

  return {
    _id: hostDoc._id,
    publicUserId: hostDoc.publicUserId,
    username: hostDoc.username,
    displayName: hostDoc.profile.displayName,
    avatarUrl: hostDoc.profile.avatarUrl || '',
    university: hostDoc.universityId
      ? {
          _id: hostDoc.universityId._id || hostDoc.universityId,
          name: hostDoc.universityId.name,
          shortName: hostDoc.universityId.shortName,
        }
      : null,
    ratingSummary: hostDoc.ratingSummary || { average: 0, reviewCount: 0 },
    travelGuideBadge: hostDoc.travelGuideBadge || { earned: false },
    isVerified: Boolean(hostDoc.emailVerifiedAt),
  };
}

function computeAvailability(trip, acceptedCount) {
  const remainingSeats = Math.max(0, trip.maxParticipants - acceptedCount);

  let availabilityStatus = 'Open';
  if (trip.status === 'cancelled') {
    availabilityStatus = 'Cancelled';
  } else if (!isRegistrationOpen(trip)) {
    availabilityStatus = 'Closed';
  } else if (remainingSeats <= 0) {
    availabilityStatus = 'Full';
  }

  return {
    acceptedCount,
    remainingSeats,
    isFull: remainingSeats <= 0,
    availabilityStatus,
  };
}

function formatPublicTrip(tripDoc, acceptedCount = 0) {
  const trip = tripDoc.toObject ? tripDoc.toObject() : tripDoc;
  const hostSummary = formatHostSummary(trip.hostId);
  const availability = computeAvailability(trip, acceptedCount);

  return {
    _id: trip._id,
    hostId: hostSummary._id,
    hostSummary,
    title: trip.title,
    description: trip.description,
    coverImageUrl: trip.coverImageUrl || '',
    tripType: trip.tripType,
    destination: trip.destination,
    startAt: trip.startAt,
    endAt: trip.endAt,
    registrationDeadline: trip.registrationDeadline,
    maxParticipants: trip.maxParticipants,
    status: trip.status,
    registrationOpen: trip.registrationOpen !== false,
    registrationClosedAt: trip.registrationClosedAt || null,
    cancellationReason: trip.status === 'cancelled' ? trip.cancellationReason || '' : '',
    rules: trip.rules || [],
    transportPreview: trip.transportPreview || { mode: '', summary: '' },
    accommodationPreview: trip.accommodationPreview || { type: '', summary: '' },
    budget: trip.budget || { currency: 'BDT', items: [], estimatedTotal: 0, estimatedPerPerson: 0 },
    ...availability,
    createdAt: trip.createdAt,
    updatedAt: trip.updatedAt,
  };
}

// POST /api/trips — Create and save a draft or published (upcoming) trip (Member 2 - F5)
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

    let calculatedBudget;
    if (budget) {
      const budgetResult = buildBudget(budget, capacity);
      if (budgetResult.error) {
        return res.status(400).json({ success: false, message: budgetResult.error });
      }
      calculatedBudget = budgetResult.budget;
    }

    const hostId = req.user._id;
    const tripStatus = status === 'upcoming' ? 'upcoming' : 'draft';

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

    await newTrip.populate({
      path: 'hostId',
      select: 'publicUserId username profile.displayName profile.avatarUrl universityId ratingSummary travelGuideBadge emailVerifiedAt',
      populate: { path: 'universityId', select: 'name shortName' },
    });

    emitTripsChanged({ action: 'created', tripId: String(newTrip._id), status: newTrip.status });

    res.status(201).json({
      success: true,
      message:
        tripStatus === 'upcoming'
          ? 'Trip published successfully!'
          : 'Trip saved as draft!',
      data: formatPublicTrip(newTrip, 0),
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/trips — Browse, search, and filter published trips (Member 1 - F1)
// Supports ?mine=true for the authenticated host's own hosted trips (including drafts).
export async function getTrips(req, res, next) {
  try {
    const {
      mine,
      status,
      search,
      q,
      destination,
      startDate,
      endDate,
      maxBudget,
      seatsOnly,
      tripType,
    } = req.query;

    const filter = {};
    const isAdmin = req.user?.role === 'admin';
    const isMine = mine === 'true';

    if (isMine) {
      filter.hostId = req.user._id;
      if (status && status !== 'all') {
        filter.status = status;
      }
    } else if (isAdmin && status === 'all') {
      // Admin moderation visibility can inspect all statuses
    } else if (isAdmin && status && status !== 'upcoming') {
      filter.status = status;
    } else {
      // Member 1 Homepage discovery: upcoming published trips with open registration
      filter.status = 'upcoming';
      filter.registrationOpen = { $ne: false };
      filter.registrationClosedAt = null;
      filter.registrationDeadline = { $gte: getStartOfToday() };
    }

    const searchTerm = (search ?? q ?? '').trim();
    if (searchTerm) {
      const rx = new RegExp(escapeRegex(searchTerm), 'i');
      filter.$or = [
        { title: rx },
        { 'destination.name': rx },
        { 'destination.country': rx },
        { description: rx },
        { tripType: rx },
      ];
    }

    if (destination?.trim()) {
      filter['destination.name'] = new RegExp(escapeRegex(destination.trim()), 'i');
    }

    if (tripType?.trim() && tripType !== 'all') {
      filter.tripType = tripType.trim();
    }

    if (startDate) {
      const parsedStart = new Date(startDate);
      if (Number.isNaN(parsedStart.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid start date filter.' });
      }
      parsedStart.setHours(0, 0, 0, 0);
      filter.startAt = { $gte: parsedStart };
    }

    if (endDate) {
      const parsedEnd = new Date(endDate);
      if (Number.isNaN(parsedEnd.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid return date filter.' });
      }
      parsedEnd.setHours(23, 59, 59, 999);
      filter.endAt = { $lte: parsedEnd };
    }

    if (maxBudget !== undefined && maxBudget !== '') {
      const budgetLimit = Number(maxBudget);
      if (!Number.isFinite(budgetLimit) || budgetLimit < 0) {
        return res.status(400).json({ success: false, message: 'Invalid max budget filter.' });
      }
      filter['budget.estimatedPerPerson'] = { $lte: budgetLimit };
    }

    const sortOrder = isMine ? { createdAt: -1 } : { startAt: 1, createdAt: -1 };

    const trips = await Trip.find(filter)
      .populate({
        path: 'hostId',
        select:
          'publicUserId username profile.displayName profile.avatarUrl universityId ratingSummary travelGuideBadge emailVerifiedAt',
        populate: { path: 'universityId', select: 'name shortName' },
      })
      .sort(sortOrder);

    const tripIds = trips.map((t) => t._id);
    const acceptedCounts = await getAcceptedCountsByTripIds(tripIds);

    let results = trips.map((trip) =>
      formatPublicTrip(trip, acceptedCounts.get(String(trip._id)) || 0)
    );

    if (seatsOnly === 'true') {
      results = results.filter((trip) => trip.remainingSeats > 0);
    }

    res.status(200).json({
      success: true,
      count: results.length,
      data: results,
    });
  } catch (error) {
    next(error);
  }
}

// Only day labels and activity titles belong in the public preview, never notes or locations.
function formatItineraryPreview(itinerary) {
  if (!Array.isArray(itinerary)) return [];
  return itinerary.map((day, index) => {
    const activities = Array.isArray(day?.activities) ? day.activities : [];
    return {
      dayLabel: (typeof day?.dayLabel === 'string' && day.dayLabel.trim()) || `Day ${index + 1}`,
      activities: activities
        .map((activity) => (typeof activity === 'string' ? activity : activity?.title))
        .filter((title) => typeof title === 'string' && title.trim()),
    };
  });
}

// GET /api/trips/:tripId — Public trip details and availability (Member 1 - F2)
export async function getTripById(req, res, next) {
  try {
    const { tripId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    }

    const trip = await Trip.findById(tripId)
      .select(
        'hostId title description coverImageUrl tripType destination.name destination.country ' +
          'startAt endAt registrationDeadline maxParticipants status registrationOpen ' +
          'registrationClosedAt cancellationReason rules transportPreview.mode transportPreview.summary ' +
          'accommodationPreview.type accommodationPreview.summary budget.currency budget.items.category ' +
          'budget.items.description budget.items.estimatedAmount budget.estimatedTotal budget.estimatedPerPerson ' +
          'itinerary.dayLabel itinerary.activities createdAt updatedAt'
      )
      .populate({
        path: 'hostId',
        select:
          'publicUserId username profile.displayName profile.avatarUrl universityId ratingSummary travelGuideBadge emailVerifiedAt',
        populate: { path: 'universityId', select: 'name shortName' },
      })
      .lean();

    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const isHost = req.user && String(trip.hostId?._id || trip.hostId) === String(req.user._id);
    const isAdmin = req.user?.role === 'admin';
    if (trip.status === 'draft' && !isHost && !isAdmin) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const acceptedCounts = await getAcceptedCountsByTripIds([trip._id]);
    const formatted = formatPublicTrip(trip, acceptedCounts.get(String(trip._id)) || 0);

    res.status(200).json({
      success: true,
      data: {
        ...formatted,
        registrationEndsAt: getRegistrationEndsAt(trip),
        itineraryPreview: formatItineraryPreview(trip.itinerary),
      },
    });
  } catch (error) {
    next(error);
  }
}
