import mongoose from 'mongoose';
import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';
import { emitTripsChanged } from '../config/socket.js';
import { notifyUser } from '../utils/notify.js';
import { countAccepted, findScheduleConflict, isRegistrationOpen } from '../utils/tripRules.js';

const TRIP_FIELDS = 'title destination startAt endAt maxParticipants status coverImageUrl hostId';

function formatMyRequest(requestDoc) {
  const request = requestDoc.toObject ? requestDoc.toObject() : requestDoc;
  const trip = request.tripId && request.tripId.title ? request.tripId : null;
  const host = trip?.hostId?.profile ? trip.hostId : null;

  return {
    _id: request._id,
    status: request.status,
    requestedAt: request.requestedAt,
    decidedAt: request.decidedAt,
    withdrawnAt: request.withdrawnAt,
    tripId: trip ? trip._id : request.tripId,
    trip: trip && {
      _id: trip._id,
      title: trip.title,
      destination: trip.destination,
      startAt: trip.startAt,
      endAt: trip.endAt,
      status: trip.status,
      coverImageUrl: trip.coverImageUrl || '',
      hostName: host?.profile?.displayName || 'TripMate Host',
    },
  };
}

// POST /api/join-requests — Request to join a published trip (Member 3 - F9)
export async function requestToJoin(req, res, next) {
  try {
    const { tripId } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    }

    const trip = await Trip.findById(tripId);
    if (!trip || trip.status === 'draft') {
      return res.status(404).json({ success: false, message: 'Trip not found.' });
    }

    if (String(trip.hostId) === String(req.user._id)) {
      return res
        .status(400)
        .json({ success: false, message: 'You cannot request to join your own trip.' });
    }

    if (!isRegistrationOpen(trip)) {
      return res
        .status(409)
        .json({ success: false, message: 'This trip is not open for join requests.' });
    }

    if ((await countAccepted(trip._id)) >= trip.maxParticipants) {
      return res.status(409).json({ success: false, message: 'This trip is already full.' });
    }

    const existing = await TripParticipant.findOne({ tripId: trip._id, userId: req.user._id });
    const blocked = {
      pending: 'You have already requested to join this trip.',
      accepted: 'You are already a participant of this trip.',
      rejected: 'The host has declined your request for this trip.',
    };
    if (existing && blocked[existing.status]) {
      return res.status(409).json({ success: false, message: blocked[existing.status] });
    }

    const conflict = await findScheduleConflict(req.user._id, trip);
    if (conflict) {
      return res.status(409).json({
        success: false,
        message: `This trip overlaps with "${conflict.title}", which you are already part of.`,
      });
    }

    let request;
    if (existing) {
      // Only one simultaneous resubmission may reactivate a withdrawn request.
      request = await TripParticipant.findOneAndUpdate(
        { _id: existing._id, userId: req.user._id, status: 'withdrawn' },
        { status: 'pending', requestedAt: new Date(), withdrawnAt: null },
        { returnDocument: 'after' }
      );
      if (!request) {
        return res.status(409).json({ success: false, message: 'This request has already changed.' });
      }
    } else {
      request = await TripParticipant.create({ tripId: trip._id, userId: req.user._id });
    }

    const studentName = req.user?.profile?.displayName || req.user?.username || 'A student';
    await notifyUser({
      recipientId: trip.hostId,
      actorId: req.user._id,
      tripId: trip._id,
      type: 'join_request_received',
      title: 'New join request',
      message: `${studentName} requested to join "${trip.title}".`,
      link: `/host-requests?trip=${trip._id}`,
    });

    emitTripsChanged({ action: 'join-requested', tripId: String(trip._id) });

    res.status(201).json({
      success: true,
      message: 'Your request has been submitted. Waiting for host approval.',
      data: formatMyRequest(request),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ success: false, message: 'You have already requested to join this trip.' });
    }
    next(error);
  }
}

// GET /api/join-requests/mine — The logged-in student's own requests (?tripId= for one trip)
export async function getMyRequests(req, res, next) {
  try {
    res.set('Cache-Control', 'private, no-store');
    const filter = { userId: req.user._id };

    if (req.query.tripId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.tripId)) {
        return res.status(400).json({ success: false, message: 'Invalid trip ID.' });
      }
      filter.tripId = req.query.tripId;
    }

    const requests = await TripParticipant.find(filter)
      .populate({
        path: 'tripId',
        select: TRIP_FIELDS,
        populate: { path: 'hostId', select: 'profile.displayName' },
      })
      .sort({ requestedAt: -1 });

    res.status(200).json({
      success: true,
      count: requests.length,
      data: requests.map(formatMyRequest),
    });
  } catch (error) {
    next(error);
  }
}

// PATCH /api/join-requests/:requestId/withdraw — Withdraw your own pending request
export async function withdrawRequest(req, res, next) {
  try {
    const { requestId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({ success: false, message: 'Invalid request ID.' });
    }

    const request = await TripParticipant.findOneAndUpdate(
      { _id: requestId, userId: req.user._id, status: 'pending' },
      { status: 'withdrawn', withdrawnAt: new Date() },
      { returnDocument: 'after' }
    );

    if (!request) {
      const exists = await TripParticipant.findOne({ _id: requestId, userId: req.user._id });
      return exists
        ? res
            .status(409)
            .json({ success: false, message: 'Only pending requests can be withdrawn.' })
        : res.status(404).json({ success: false, message: 'Request not found.' });
    }

    emitTripsChanged({ action: 'join-withdrawn', tripId: String(request.tripId) });

    res.status(200).json({
      success: true,
      message: 'Your request has been withdrawn.',
      data: formatMyRequest(request),
    });
  } catch (error) {
    next(error);
  }
}
