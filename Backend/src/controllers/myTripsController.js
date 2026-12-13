// My Trips and Participant Information (Member 4 - F14)
// "My Trips" is not a collection: it is assembled from hosted trips + the user's TripParticipant records.
import mongoose from 'mongoose';
import AttendeePayment from '../models/AttendeePayment.js';
import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';
import '../models/User.js';
import '../models/University.js';
import { countAccepted } from '../utils/tripRules.js';
import { buildCalendarEvent, formatPayment, getTripCategory } from '../utils/myTrips.js';

const HOST_SELECT = 'profile.displayName profile.avatarUrl universityId ratingSummary travelGuideBadge emailVerifiedAt';
const HOST_POPULATE = {
  path: 'hostId',
  select: HOST_SELECT,
  populate: { path: 'universityId', select: 'name shortName' },
};

// Safe fields for list cards. Private logistics are never selected here.
const LIST_TRIP_FIELDS =
  'hostId title coverImageUrl destination.name startAt endAt status maxParticipants ' +
  'budget.currency budget.estimatedPerPerson';

function hostName(hostDoc) {
  return hostDoc?.profile?.displayName || 'TripMate Student Host';
}

function listCard(trip, role, acceptedCount, extra = {}) {
  return {
    tripId: trip._id,
    role,
    status: trip.status,
    category: getTripCategory(trip),
    title: trip.title,
    coverImageUrl: trip.coverImageUrl || '',
    destination: trip.destination?.name || '',
    startAt: trip.startAt,
    endAt: trip.endAt,
    currency: trip.budget?.currency || 'BDT',
    perPersonBudget: trip.budget?.estimatedPerPerson || 0,
    maxParticipants: trip.maxParticipants,
    acceptedCount,
    hostName: hostName(trip.hostId),
    ...extra,
  };
}

async function acceptedCountMap(tripIds) {
  if (!tripIds.length) return new Map();
  const rows = await TripParticipant.aggregate([
    { $match: { tripId: { $in: tripIds }, status: 'accepted' } },
    { $group: { _id: '$tripId', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

// GET /api/my-trips — hosted trips, accepted joined trips and (separately) pending requests
export async function getMyTrips(req, res, next) {
  try {
    res.set('Cache-Control', 'private, no-store');
    const userId = req.user._id;

    const [hostedTrips, participations] = await Promise.all([
      Trip.find({ hostId: userId }).select(LIST_TRIP_FIELDS).populate(HOST_POPULATE).sort({ startAt: 1 }),
      TripParticipant.find({ userId, status: { $in: ['accepted', 'pending'] } })
        .populate({ path: 'tripId', select: LIST_TRIP_FIELDS, populate: HOST_POPULATE })
        .sort({ requestedAt: -1 }),
    ]);

    // A participation whose trip was deleted is skipped instead of crashing the page.
    const valid = participations.filter((p) => p.tripId && typeof p.tripId === 'object');
    const accepted = valid.filter((p) => p.status === 'accepted');
    const pending = valid.filter((p) => p.status === 'pending');

    const counts = await acceptedCountMap([
      ...hostedTrips.map((t) => t._id),
      ...accepted.map((p) => p.tripId._id),
    ]);

    // Only this user's own payment records (always filtered by userId).
    const payments = accepted.length
      ? await AttendeePayment.find({
          userId,
          tripId: { $in: accepted.map((p) => p.tripId._id) },
        })
      : [];
    const paymentByTrip = new Map(payments.map((p) => [String(p.tripId), formatPayment(p)]));

    const hosted = hostedTrips.map((trip) =>
      listCard(trip, 'hosting', counts.get(String(trip._id)) || 0)
    );
    const joined = accepted
      // Hosting and joining the same trip cannot happen, but never list a trip twice.
      .filter((p) => String(p.tripId.hostId?._id || p.tripId.hostId) !== String(userId))
      .map((p) =>
        listCard(p.tripId, 'joined', counts.get(String(p.tripId._id)) || 0, {
          payment: paymentByTrip.get(String(p.tripId._id)) || null,
          calendarAdded: Boolean(p.calendarEventId),
        })
      );

    // Pending requests expose only public card fields and never grant private access.
    const pendingRequests = pending.map((p) => ({
      requestId: p._id,
      requestedAt: p.requestedAt,
      tripId: p.tripId._id,
      title: p.tripId.title,
      destination: p.tripId.destination?.name || '',
      startAt: p.tripId.startAt,
      endAt: p.tripId.endAt,
      coverImageUrl: p.tripId.coverImageUrl || '',
      tripStatus: p.tripId.status,
      hostName: hostName(p.tripId.hostId),
    }));

    const trips = [...hosted, ...joined];
    const categories = ['upcoming', 'ongoing', 'completed', 'cancelled'];
    const summary = Object.fromEntries(
      categories.map((category) => [
        category,
        {
          all: trips.filter((t) => t.category === category).length,
          joined: joined.filter((t) => t.category === category).length,
          hosting: hosted.filter((t) => t.category === category).length,
        },
      ])
    );

    res.status(200).json({
      success: true,
      data: { trips, pendingRequests, summary },
    });
  } catch (error) {
    next(error);
  }
}

function formatItinerary(itinerary) {
  return (itinerary || []).map((day, index) => ({
    date: day.date || null,
    dayLabel: day.dayLabel || `Day ${index + 1}`,
    activities: (day.activities || []).map((a) =>
      typeof a === 'string' ? { title: a } : {
        title: a.title,
        startTime: a.startTime || '',
        location: a.location || '',
        notes: a.notes || '',
      }
    ),
  }));
}

// Resolves the caller's access: host, accepted participant, or none.
async function resolveAccess(tripId, user) {
  const trip = await Trip.findById(tripId).populate(HOST_POPULATE);
  if (!trip) return { error: { status: 404, message: 'Trip not found.' } };

  const isHost = String(trip.hostId?._id || trip.hostId) === String(user._id);
  if (isHost) return { trip, role: 'hosting', participation: null };

  const participation = await TripParticipant.findOne({
    tripId: trip._id,
    userId: user._id,
    status: 'accepted',
  });
  if (!participation || trip.status === 'draft') {
    // Same message for pending/rejected/withdrawn/unrelated users: no information leaks.
    return {
      error: {
        status: 403,
        message: 'Private trip information is available only to the host and accepted participants.',
      },
    };
  }
  return { trip, role: 'joined', participation };
}

// GET /api/my-trips/:tripId — private participant information
export async function getMyTripDetails(req, res, next) {
  try {
    res.set('Cache-Control', 'private, no-store');
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    }

    const access = await resolveAccess(tripId, req.user);
    if (access.error) {
      return res.status(access.error.status).json({ success: false, message: access.error.message });
    }
    const { trip, role, participation } = access;
    const tripObj = trip.toObject();
    const host = trip.hostId;

    // Payment: always queried by tripId AND the authenticated user, never by trip alone.
    const payment =
      role === 'joined'
        ? formatPayment(await AttendeePayment.findOne({ tripId: trip._id, userId: req.user._id }))
        : null;

    const acceptedCount = await countAccepted(trip._id);
    const privateDetails = tripObj.privateDetails || {};

    res.status(200).json({
      success: true,
      data: {
        role,
        category: getTripCategory(trip),
        trip: {
          _id: trip._id,
          title: trip.title,
          description: trip.description,
          coverImageUrl: trip.coverImageUrl || '',
          tripType: trip.tripType,
          destination: trip.destination,
          startAt: trip.startAt,
          endAt: trip.endAt,
          status: trip.status,
          cancellationReason: trip.status === 'cancelled' ? trip.cancellationReason || '' : '',
          maxParticipants: trip.maxParticipants,
          acceptedCount,
          rules: trip.rules || [],
          budget: trip.budget || { currency: 'BDT', items: [], estimatedTotal: 0, estimatedPerPerson: 0 },
          transport: { ...(privateDetails.transport || {}) },
          accommodation: { ...(privateDetails.accommodation || {}) },
          paymentInstructions: privateDetails.paymentInstructions || '',
          itinerary: formatItinerary(tripObj.itinerary),
        },
        host: {
          _id: host?._id,
          displayName: hostName(host),
          avatarUrl: host?.profile?.avatarUrl || '',
          university: host?.universityId?.name || '',
          ratingSummary: host?.ratingSummary || { average: 0, reviewCount: 0 },
          travelGuideBadge: host?.travelGuideBadge || { earned: false },
        },
        payment,
        calendar:
          role === 'joined'
            ? {
                available: ['upcoming', 'ongoing'].includes(trip.status),
                added: Boolean(participation.calendarEventId),
                addedAt: participation.calendarAddedAt || null,
                eventLink: participation.calendarEventLink || '',
              }
            : { available: false, added: false },
      },
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/my-trips/:tripId/calendar — one-way "Add to Google Calendar" (no two-way sync)
// The browser obtains a short-lived Google access token (calendar.events scope) and sends it once;
// it is used for a single events.insert call and is never stored or logged.
export async function addTripToCalendar(req, res, next) {
  try {
    const { tripId } = req.params;
    const accessToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';

    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    }
    if (!accessToken) {
      return res.status(400).json({ success: false, message: 'Google Calendar permission is required.' });
    }

    const access = await resolveAccess(tripId, req.user);
    if (access.error) {
      return res.status(access.error.status).json({ success: false, message: access.error.message });
    }
    const { trip, role, participation } = access;

    if (role !== 'joined') {
      return res
        .status(400)
        .json({ success: false, message: 'Only accepted participants can add a joined trip to their calendar.' });
    }
    if (!['upcoming', 'ongoing'].includes(trip.status)) {
      return res
        .status(409)
        .json({ success: false, message: `A ${trip.status} trip cannot be added to a calendar.` });
    }
    // One event per accepted trip.
    if (participation.calendarEventId) {
      return res.status(409).json({
        success: false,
        message: 'This trip was already added to your Google Calendar.',
        data: { eventLink: participation.calendarEventLink || '' },
      });
    }

    const event = buildCalendarEvent(trip, hostName(trip.hostId), process.env.CLIENT_URL);

    let googleResponse;
    try {
      googleResponse = await fetch(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(event),
        }
      );
    } catch {
      return res
        .status(502)
        .json({ success: false, message: 'Could not reach Google Calendar. Please try again later.' });
    }

    if (!googleResponse.ok) {
      const authProblem = googleResponse.status === 401 || googleResponse.status === 403;
      return res.status(authProblem ? 400 : 502).json({
        success: false,
        message: authProblem
          ? 'Google did not allow adding the event. Please allow calendar access and try again.'
          : 'Google Calendar could not create the event. Please try again later.',
      });
    }

    const created = await googleResponse.json();
    const updated = await TripParticipant.findOneAndUpdate(
      { _id: participation._id, calendarEventId: null },
      {
        calendarEventId: created.id,
        calendarEventLink: created.htmlLink || '',
        calendarAddedAt: new Date(),
      },
      { returnDocument: 'after' }
    );

    res.status(201).json({
      success: true,
      message: 'Trip added to your Google Calendar.',
      data: {
        added: true,
        addedAt: updated?.calendarAddedAt || new Date(),
        eventLink: created.htmlLink || '',
      },
    });
  } catch (error) {
    next(error);
  }
}
