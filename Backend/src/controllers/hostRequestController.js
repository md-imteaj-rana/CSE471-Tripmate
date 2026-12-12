import mongoose from 'mongoose';
import AttendeePayment from '../models/AttendeePayment.js';
import Notification from '../models/Notification.js';
import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';
import { emitTripsChanged } from '../config/socket.js';
import { countAccepted, findScheduleConflict } from '../utils/tripRules.js';

const REQUEST_STATUSES = ['pending', 'accepted', 'rejected', 'withdrawn'];

function formatApplicant(userDoc) {
  if (!userDoc || !userDoc.profile) {
    return { _id: userDoc ? String(userDoc._id || userDoc) : null, displayName: 'TripMate Student' };
  }

  return {
    _id: userDoc._id,
    username: userDoc.username,
    displayName: userDoc.profile.displayName,
    avatarUrl: userDoc.profile.avatarUrl || '',
    department: userDoc.profile.department || '',
    university: userDoc.universityId?.name
      ? { name: userDoc.universityId.name, shortName: userDoc.universityId.shortName }
      : null,
    isVerified: Boolean(userDoc.emailVerifiedAt),
  };
}

function formatHostRequest(requestDoc) {
  const request = requestDoc.toObject ? requestDoc.toObject() : requestDoc;
  return {
    _id: request._id,
    status: request.status,
    requestedAt: request.requestedAt,
    decidedAt: request.decidedAt,
    withdrawnAt: request.withdrawnAt,
    applicant: formatApplicant(request.userId),
  };
}

function canAcceptParticipants(trip) {
  return trip.status === 'upcoming' && trip.registrationOpen !== false && !trip.registrationClosedAt;
}

async function loadRequestForHost(req, res) {
  const { requestId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    res.status(400).json({ success: false, message: 'Invalid request ID.' });
    return null;
  }

  const request = await TripParticipant.findById(requestId);
  if (!request) {
    res.status(404).json({ success: false, message: 'Request not found.' });
    return null;
  }

  const trip = await Trip.findById(request.tripId);
  if (!trip || String(trip.hostId) !== String(req.user._id)) {
    res
      .status(403)
      .json({ success: false, message: 'Only the trip host can manage its join requests.' });
    return null;
  }

  return { request, trip };
}

async function notifyApplicant(request, trip, hostId, decision) {
  try {
    await Notification.create({
      recipientId: request.userId,
      actorId: hostId,
      tripId: trip._id,
      type: decision === 'accepted' ? 'join_request_accepted' : 'join_request_rejected',
      title: decision === 'accepted' ? 'Join request accepted' : 'Join request declined',
      message:
        decision === 'accepted'
          ? `You're in! The host accepted your request to join "${trip.title}".`
          : `The host declined your request to join "${trip.title}".`,
    });
  } catch (error) {
    console.warn('Could not save join decision notification:', error.message);
  }
}

// GET /api/join-requests/hosting — Requests sent to the logged-in host's trips (Member 3 - F10)
// ?status=pending|accepted|rejected|withdrawn|all (default pending), ?tripId= for one trip
export async function getHostRequests(req, res, next) {
  try {
    res.set('Cache-Control', 'private, no-store');
    const { status = 'pending', tripId } = req.query;

    if (status !== 'all' && !REQUEST_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status filter.' });
    }

    const tripFilter = { hostId: req.user._id, status: { $ne: 'draft' } };
    if (tripId) {
      if (!mongoose.Types.ObjectId.isValid(tripId)) {
        return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
      }
      tripFilter._id = tripId;
    }

    const trips = await Trip.find(tripFilter)
      .select('title destination startAt endAt maxParticipants status registrationOpen registrationClosedAt')
      .sort({ startAt: 1 });

    if (trips.length === 0) {
      return res.status(200).json({ success: true, count: 0, data: [] });
    }

    const requestFilter = { tripId: { $in: trips.map((t) => t._id) } };
    if (status !== 'all') requestFilter.status = status;

    const [requests, acceptedCounts] = await Promise.all([
      TripParticipant.find(requestFilter)
        .populate({
          path: 'userId',
          select: 'username profile.displayName profile.avatarUrl profile.department universityId emailVerifiedAt',
          populate: { path: 'universityId', select: 'name shortName' },
        })
        .sort({ requestedAt: 1 }),
      Promise.all(trips.map((trip) => countAccepted(trip._id))),
    ]);

    const data = trips
      .map((trip, index) => ({
        _id: trip._id,
        title: trip.title,
        destination: trip.destination,
        startAt: trip.startAt,
        endAt: trip.endAt,
        status: trip.status,
        maxParticipants: trip.maxParticipants,
        acceptedCount: acceptedCounts[index],
        remainingSeats: Math.max(0, trip.maxParticipants - acceptedCounts[index]),
        canAccept: canAcceptParticipants(trip),
        requests: requests
          .filter((r) => String(r.tripId) === String(trip._id))
          .map(formatHostRequest),
      }))
      .filter((trip) => tripId || trip.requests.length > 0);

    res.status(200).json({
      success: true,
      count: data.reduce((sum, trip) => sum + trip.requests.length, 0),
      data,
    });
  } catch (error) {
    next(error);
  }
}

// PATCH /api/join-requests/:requestId/accept — Host accepts a pending request
export async function acceptRequest(req, res, next) {
  try {
    const found = await loadRequestForHost(req, res);
    if (!found) return;
    const { request, trip } = found;

    if (request.status !== 'pending') {
      return res
        .status(409)
        .json({ success: false, message: `This request is already ${request.status}.` });
    }

    if (!canAcceptParticipants(trip)) {
      return res
        .status(409)
        .json({ success: false, message: 'This trip is no longer accepting participants.' });
    }

    if ((await countAccepted(trip._id)) >= trip.maxParticipants) {
      return res.status(409).json({ success: false, message: 'This trip is already full.' });
    }

    const conflict = await findScheduleConflict(request.userId, trip);
    if (conflict) {
      return res.status(409).json({
        success: false,
        message: `This student is already part of an overlapping trip ("${conflict.title}").`,
      });
    }

    const accepted = await TripParticipant.findOneAndUpdate(
      { _id: request._id, status: 'pending' },
      { status: 'accepted', decidedAt: new Date(), decidedBy: req.user._id },
      { returnDocument: 'after' }
    );

    if (!accepted) {
      return res
        .status(409)
        .json({ success: false, message: 'This request has already been handled.' });
    }

    const seatHolders = await TripParticipant.find({ tripId: trip._id, status: 'accepted' })
      .sort({ decidedAt: 1, _id: 1 })
      .limit(trip.maxParticipants)
      .select('_id');

    if (!seatHolders.some((p) => String(p._id) === String(accepted._id))) {
      await TripParticipant.updateOne(
        { _id: accepted._id, status: 'accepted' },
        { status: 'pending', decidedAt: null, decidedBy: null }
      );
      return res.status(409).json({
        success: false,
        message: 'Another request was accepted at the same time and the trip is now full.',
      });
    }

    await AttendeePayment.findOneAndUpdate(
      { tripId: trip._id, userId: accepted.userId },
      {
        $setOnInsert: {
          amountDue: trip.budget?.estimatedPerPerson || 0,
          amountPaid: 0,
          status: 'unpaid',
          updatedBy: req.user._id,
          lastUpdatedAt: new Date(),
        },
      },
      { upsert: true }
    );

    await notifyApplicant(accepted, trip, req.user._id, 'accepted');
    emitTripsChanged({ action: 'join-accepted', tripId: String(trip._id) });

    res.status(200).json({
      success: true,
      message: 'Request accepted. The student has been added to the trip.',
      data: { _id: accepted._id, status: accepted.status, decidedAt: accepted.decidedAt },
    });
  } catch (error) {
    next(error);
  }
}

// PATCH /api/join-requests/:requestId/reject — Host rejects a pending request
export async function rejectRequest(req, res, next) {
  try {
    const found = await loadRequestForHost(req, res);
    if (!found) return;
    const { request, trip } = found;

    if (request.status !== 'pending') {
      return res
        .status(409)
        .json({ success: false, message: `This request is already ${request.status}.` });
    }

    const rejected = await TripParticipant.findOneAndUpdate(
      { _id: request._id, status: 'pending' },
      { status: 'rejected', decidedAt: new Date(), decidedBy: req.user._id },
      { returnDocument: 'after' }
    );

    if (!rejected) {
      return res
        .status(409)
        .json({ success: false, message: 'This request has already been handled.' });
    }

    await notifyApplicant(rejected, trip, req.user._id, 'rejected');
    emitTripsChanged({ action: 'join-rejected', tripId: String(trip._id) });

    res.status(200).json({
      success: true,
      message: 'Request rejected.',
      data: { _id: rejected._id, status: rejected.status, decidedAt: rejected.decidedAt },
    });
  } catch (error) {
    next(error);
  }
}
