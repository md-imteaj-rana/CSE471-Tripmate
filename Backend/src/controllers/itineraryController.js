import mongoose from 'mongoose';
import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';
import { emitTripsChanged } from '../config/socket.js';

// Collaborative Trip Itinerary Management (Member 2 - Module 3, F7)
// Stores day-by-day plans directly inside Trip.itinerary (no separate collection).

function formatItinerary(itinerary) {
  return (itinerary || []).map((day, index) => ({
    date: day.date || null,
    dayLabel: day.dayLabel || `Day ${index + 1}`,
    activities: (day.activities || []).map((activity) => ({
      title: activity.title || '',
      startTime: activity.startTime || '',
      location: activity.location || '',
      notes: activity.notes || '',
    })),
  }));
}

function validateAndCleanItinerary(rawItinerary) {
  if (!Array.isArray(rawItinerary)) {
    return { error: 'Itinerary must be a list of days.' };
  }

  if (rawItinerary.length > 30) {
    return { error: 'Itinerary cannot have more than 30 days.' };
  }

  const cleaned = [];

  for (let i = 0; i < rawItinerary.length; i += 1) {
    const rawDay = rawItinerary[i];
    if (!rawDay || typeof rawDay !== 'object') {
      return { error: `Day ${i + 1} has an invalid format.` };
    }

    const dayLabel = String(rawDay.dayLabel || '').trim() || `Day ${i + 1}`;
    if (dayLabel.length > 60) {
      return { error: `Day ${i + 1} label cannot exceed 60 characters.` };
    }

    let parsedDate = null;
    if (rawDay.date !== undefined && rawDay.date !== null && String(rawDay.date).trim() !== '') {
      parsedDate = new Date(rawDay.date);
      if (Number.isNaN(parsedDate.getTime())) {
        return { error: `Day ${i + 1} has an invalid date.` };
      }
    }

    const rawActivities = Array.isArray(rawDay.activities) ? rawDay.activities : [];
    if (rawActivities.length > 30) {
      return { error: `${dayLabel} cannot have more than 30 activities.` };
    }

    const activities = [];
    for (let j = 0; j < rawActivities.length; j += 1) {
      const item = rawActivities[j];
      const title = String(item?.title || '').trim();
      if (!title) {
        return { error: `${dayLabel}, activity ${j + 1}: title is required.` };
      }
      if (title.length > 150) {
        return { error: `${dayLabel}, activity ${j + 1}: title cannot exceed 150 characters.` };
      }

      const startTime = String(item?.startTime || '').trim();
      const location = String(item?.location || '').trim();
      const notes = String(item?.notes || '').trim();

      if (startTime.length > 30) {
        return { error: `${dayLabel}, activity ${j + 1}: start time is too long.` };
      }
      if (location.length > 150) {
        return { error: `${dayLabel}, activity ${j + 1}: location cannot exceed 150 characters.` };
      }
      if (notes.length > 500) {
        return { error: `${dayLabel}, activity ${j + 1}: notes cannot exceed 500 characters.` };
      }

      activities.push({ title, startTime, location, notes });
    }

    cleaned.push({
      date: parsedDate,
      dayLabel,
      activities,
    });
  }

  return { itinerary: cleaned };
}

// GET /api/trips/:tripId/itinerary
// Host and accepted participants can read the full published itinerary (host can also read draft).
export async function getTripItinerary(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    }

    const trip = await Trip.findById(tripId).select('hostId title startAt endAt status itinerary');
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    const isHost = String(trip.hostId) === String(req.user._id);
    let canRead = isHost;

    if (!canRead && trip.status !== 'draft') {
      const accepted = await TripParticipant.findOne({
        tripId: trip._id,
        userId: req.user._id,
        status: 'accepted',
      }).select('_id');
      canRead = Boolean(accepted);
    }

    if (!canRead) {
      return res.status(403).json({
        success: false,
        message: 'Full itinerary is available only to the trip host and accepted participants.',
      });
    }

    res.status(200).json({
      success: true,
      data: {
        tripId: trip._id,
        status: trip.status,
        canEdit: isHost && !['completed', 'cancelled'].includes(trip.status),
        itinerary: formatItinerary(trip.itinerary),
      },
    });
  } catch (error) {
    next(error);
  }
}

// PUT /api/trips/:tripId/itinerary
// Host-only endpoint to add, edit, or remove itinerary days and activities.
export async function saveTripItinerary(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    }

    const trip = await Trip.findById(tripId);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    if (String(trip.hostId) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Only the trip host can edit the trip itinerary.',
      });
    }

    if (trip.status === 'completed' || trip.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: `A ${trip.status} trip itinerary cannot be edited.`,
      });
    }

    const result = validateAndCleanItinerary(req.body?.itinerary);
    if (result.error) {
      return res.status(400).json({ success: false, message: result.error });
    }

    trip.itinerary = result.itinerary;
    await trip.save();

    emitTripsChanged({ action: 'itinerary-updated', tripId: String(trip._id) });

    res.status(200).json({
      success: true,
      message: 'Trip itinerary saved successfully!',
      data: {
        tripId: trip._id,
        itinerary: formatItinerary(trip.itinerary),
      },
    });
  } catch (error) {
    next(error);
  }
}
