import mongoose from 'mongoose';
import Trip from '../models/Trip.js';
import TripMessage from '../models/TripMessage.js';
import TripParticipant from '../models/TripParticipant.js';
import { emitToTripChat } from '../config/socket.js';
import { countAccepted } from '../utils/tripRules.js';
import { getTripMembership } from '../utils/tripMembership.js';

const PAGE_SIZE = 40;
const SENDER_FIELDS = 'username profile.displayName profile.avatarUrl';

function formatMessage(messageDoc, hostId) {
  const message = messageDoc.toObject ? messageDoc.toObject() : messageDoc;
  const sender = message.senderId?.profile ? message.senderId : null;
  const senderId = sender?._id || message.senderId;

  return {
    _id: message._id,
    tripId: message.tripId,
    text: message.text,
    createdAt: message.createdAt,
    sender: {
      _id: senderId,
      displayName: sender?.profile?.displayName || sender?.username || 'TripMate member',
      avatarUrl: sender?.profile?.avatarUrl || '',
    },
    isHost: String(senderId) === String(hostId),
  };
}

function canSend(trip) {
  return trip.status !== 'cancelled';
}

async function loadMembership(req, res) {
  const { tripId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(tripId)) {
    res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    return null;
  }

  const membership = await getTripMembership(tripId, req.user._id);
  if (!membership) {
    res.status(403).json({
      success: false,
      message: 'This chat is only for the trip host and accepted participants.',
    });
    return null;
  }

  return membership;
}

// GET /api/chats — Group chats the logged-in user belongs to (Member 3 - F12)
export async function getMyChats(req, res, next) {
  try {
    res.set('Cache-Control', 'private, no-store');

    const joinedTripIds = await TripParticipant.find({ userId: req.user._id, status: 'accepted' }).distinct('tripId');
    const trips = await Trip.find({
      status: { $ne: 'draft' },
      $or: [{ hostId: req.user._id }, { _id: { $in: joinedTripIds } }],
    }).select('title destination startAt endAt status hostId coverImageUrl');

    const chats = await Promise.all(
      trips.map(async (trip) => {
        const [lastMessage, acceptedCount] = await Promise.all([
          TripMessage.findOne({ tripId: trip._id }).sort({ createdAt: -1 }).populate('senderId', SENDER_FIELDS),
          countAccepted(trip._id),
        ]);

        return {
          tripId: trip._id,
          title: trip.title,
          destination: trip.destination?.name || '',
          startAt: trip.startAt,
          endAt: trip.endAt,
          status: trip.status,
          coverImageUrl: trip.coverImageUrl || '',
          role: String(trip.hostId) === String(req.user._id) ? 'host' : 'participant',
          memberCount: acceptedCount + 1,
          lastMessage: lastMessage ? formatMessage(lastMessage, trip.hostId) : null,
        };
      })
    );

    chats.sort((a, b) => {
      if (a.lastMessage && b.lastMessage) {
        return new Date(b.lastMessage.createdAt) - new Date(a.lastMessage.createdAt);
      }
      if (a.lastMessage || b.lastMessage) return a.lastMessage ? -1 : 1;
      return new Date(a.startAt) - new Date(b.startAt);
    });

    res.status(200).json({ success: true, count: chats.length, data: chats });
  } catch (error) {
    next(error);
  }
}

// GET /api/trips/:tripId/messages — Saved messages, newest page first (?before=<ISO date> for older ones)
export async function getTripMessages(req, res, next) {
  try {
    res.set('Cache-Control', 'private, no-store');
    const membership = await loadMembership(req, res);
    if (!membership) return;
    const { trip, role } = membership;

    const filter = { tripId: trip._id };
    if (req.query.before) {
      const before = new Date(req.query.before);
      if (Number.isNaN(before.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid "before" date.' });
      }
      filter.createdAt = { $lt: before };
    }

    const page = await TripMessage.find(filter)
      .sort({ createdAt: -1 })
      .limit(PAGE_SIZE + 1)
      .populate('senderId', SENDER_FIELDS);

    const hasMore = page.length > PAGE_SIZE;
    const messages = page.slice(0, PAGE_SIZE).reverse().map((m) => formatMessage(m, trip.hostId));

    res.status(200).json({
      success: true,
      data: {
        trip: {
          _id: trip._id,
          title: trip.title,
          status: trip.status,
          startAt: trip.startAt,
          endAt: trip.endAt,
          destination: trip.destination?.name || '',
        },
        role,
        canSend: canSend(trip),
        hasMore,
        messages,
      },
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/trips/:tripId/messages — Save a message, then deliver it live to the trip's chat room
export async function sendTripMessage(req, res, next) {
  try {
    const membership = await loadMembership(req, res);
    if (!membership) return;
    const { trip } = membership;

    if (!canSend(trip)) {
      return res
        .status(409)
        .json({ success: false, message: 'This trip was cancelled, so its chat is read-only.' });
    }

    const text = String(req.body?.text ?? '').trim();
    if (!text) {
      return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
    }
    if (text.length > 1000) {
      return res.status(400).json({ success: false, message: 'Message must be at most 1000 characters.' });
    }

    const created = await TripMessage.create({ tripId: trip._id, senderId: req.user._id, text });
    const message = formatMessage(
      await TripMessage.findById(created._id).populate('senderId', SENDER_FIELDS),
      trip.hostId
    );

    emitToTripChat(String(trip._id), 'chat:message', message);

    res.status(201).json({ success: true, data: message });
  } catch (error) {
    next(error);
  }
}
