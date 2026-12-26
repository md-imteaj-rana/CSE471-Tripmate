// Manual Payment Tracking (Member 4 - F15). No payment gateway: the host records money received offline.
import mongoose from 'mongoose';
import AttendeePayment from '../models/AttendeePayment.js';
import Trip from '../models/Trip.js';
import TripParticipant from '../models/TripParticipant.js';
import '../models/User.js';
import { emitTripsChanged } from '../config/socket.js';
import { formatPayment } from '../utils/myTrips.js';

const STATUSES = ['unpaid', 'partially_paid', 'paid', 'refunded_settled'];

async function loadTrip(req, res) {
  const { tripId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(tripId)) {
    res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    return null;
  }
  const trip = await Trip.findById(tripId).select('hostId title budget');
  if (!trip) {
    res.status(404).json({ success: false, message: 'Trip not found.' });
    return null;
  }
  return trip;
}

function deriveStatus(amountDue, amountPaid) {
  if (amountPaid <= 0) return 'unpaid';
  return amountPaid >= amountDue ? 'paid' : 'partially_paid';
}

// GET /api/trips/:tripId/payments
// Host: every accepted attendee's record. Accepted participant: ONLY their own record.
export async function getTripPayments(req, res, next) {
  try {
    const trip = await loadTrip(req, res);
    if (!trip) return;

    if (String(trip.hostId) === String(req.user._id)) {
      const accepted = await TripParticipant.find({ tripId: trip._id, status: 'accepted' })
        .populate('userId', 'profile.displayName username email')
        .sort({ decidedAt: 1 });
      const payments = await AttendeePayment.find({ tripId: trip._id });
      const byUser = new Map(payments.map((p) => [String(p.userId), p]));

      const rows = accepted.map((p) => {
        const record = byUser.get(String(p.userId._id));
        return {
          userId: p.userId._id,
          displayName: p.userId.profile?.displayName || p.userId.username,
          email: p.userId.email,
          payment: formatPayment(record) || {
            amountDue: trip.budget?.estimatedPerPerson || 0,
            amountPaid: 0,
            remainingAmount: trip.budget?.estimatedPerPerson || 0,
            status: 'unpaid',
            note: '',
            lastUpdatedAt: null,
          },
        };
      });
      const totals = rows.reduce(
        (t, r) => ({
          due: t.due + r.payment.amountDue,
          paid: t.paid + r.payment.amountPaid,
          remaining: t.remaining + r.payment.remainingAmount,
        }),
        { due: 0, paid: 0, remaining: 0 }
      );
      return res.status(200).json({
        success: true,
        data: { role: 'host', currency: trip.budget?.currency || 'BDT', totals, attendees: rows },
      });
    }

    const mine = await TripParticipant.findOne({
      tripId: trip._id,
      userId: req.user._id,
      status: 'accepted',
    });
    if (!mine) {
      return res
        .status(403)
        .json({ success: false, message: 'Only the host or an accepted participant can view payments.' });
    }
    // Filter by BOTH tripId and the authenticated userId: never return other attendees.
    const record = await AttendeePayment.findOne({ tripId: trip._id, userId: req.user._id });
    res.status(200).json({
      success: true,
      data: {
        role: 'participant',
        currency: trip.budget?.currency || 'BDT',
        payment: formatPayment(record),
      },
    });
  } catch (error) {
    next(error);
  }
}

// PUT /api/trips/:tripId/payments/:userId  (host only)
export async function updateAttendeePayment(req, res, next) {
  try {
    const trip = await loadTrip(req, res);
    if (!trip) return;

    if (String(trip.hostId) !== String(req.user._id)) {
      return res
        .status(403)
        .json({ success: false, message: 'Only the trip host can update payment records.' });
    }
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: 'Invalid attendee ID.' });
    }
    const attendee = await TripParticipant.findOne({ tripId: trip._id, userId, status: 'accepted' });
    if (!attendee) {
      return res
        .status(404)
        .json({ success: false, message: 'This student is not an accepted attendee of the trip.' });
    }

    const existing = await AttendeePayment.findOne({ tripId: trip._id, userId });
    const body = req.body || {};
    const rawDue = body.amountDue !== undefined ? Number(body.amountDue) : existing?.amountDue ?? 0;
    const rawPaid = body.amountPaid !== undefined ? Number(body.amountPaid) : existing?.amountPaid ?? 0;

    for (const [label, value] of [['Amount due', rawDue], ['Amount paid', rawPaid]]) {
      if (
        !Number.isFinite(value) ||
        value < 0 ||
        value > 100000000 ||
        Math.abs(value * 100 - Math.round(value * 100)) > 1e-6
      ) {
        return res
          .status(400)
          .json({ success: false, message: `${label} must be 0 or more with at most 2 decimal places.` });
      }
    }

    const amountDue = Math.round(rawDue * 100) / 100;
    const amountPaid = Math.round(rawPaid * 100) / 100;

    let status = body.status ? String(body.status) : deriveStatus(amountDue, amountPaid);
    if (!STATUSES.includes(status)) {
      return res
        .status(400)
        .json({ success: false, message: `Status must be one of: ${STATUSES.join(', ')}.` });
    }
    if (status === 'paid' && amountPaid < amountDue) {
      return res
        .status(400)
        .json({ success: false, message: 'Status cannot be "paid" while an amount is still remaining.' });
    }
    if (status === 'unpaid' && amountPaid > 0) {
      return res
        .status(400)
        .json({ success: false, message: 'Status cannot be "unpaid" when an amount has been paid.' });
    }
    const note = body.note !== undefined ? String(body.note).trim().slice(0, 300) : existing?.note ?? '';

    const saved = await AttendeePayment.findOneAndUpdate(
      { tripId: trip._id, userId },
      { amountDue, amountPaid, status, note, updatedBy: req.user._id, lastUpdatedAt: new Date() },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    emitTripsChanged({ action: 'payment-updated', tripId: String(trip._id) });

    res.status(200).json({
      success: true,
      message: 'Payment record updated.',
      data: formatPayment(saved),
    });
  } catch (error) {
    next(error);
  }
}
