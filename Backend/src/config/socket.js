import { Server } from 'socket.io';
import { verifyFirebaseToken } from './firebase.js';
import User from '../models/User.js';
import { getTripMembership } from '../utils/tripMembership.js';

let io = null;

/**
 * Attaches Socket.IO to the HTTP server and authenticates socket connections when a token is provided.
 */
export function initSocket(httpServer, ensureDatabase) {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication required for realtime updates.'));
      }
      const decoded = await verifyFirebaseToken(token);
      if (ensureDatabase) await ensureDatabase();
      const normalizedEmail = decoded.email?.toLowerCase().trim();
      let user = await User.findOne({ firebaseUid: decoded.uid }).select('_id role accountStatus');
      if (!user && normalizedEmail) {
        user = await User.findOne({ email: normalizedEmail }).select('_id role accountStatus');
      }
      if (!user || user.accountStatus === 'suspended') {
        return next(new Error('Unauthorized socket connection.'));
      }
      socket.data.userId = String(user._id);
      socket.data.role = user.role;
      return next();
    } catch {
      return next(new Error('Invalid authentication token.'));
    }
  });

  io.on('connection', (socket) => {
    socket.join('trips:discovery');
    socket.join(`user:${socket.data.userId}`);

    socket.on('chat:join', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const tripId = String(payload?.tripId || '');
      try {
        const membership = await getTripMembership(tripId, socket.data.userId);
        if (!membership) {
          return reply({ ok: false, message: 'Only the host and accepted participants can join this chat.' });
        }
        socket.join(`trip-chat:${tripId}`);
        return reply({ ok: true });
      } catch {
        return reply({ ok: false, message: 'Could not join the chat.' });
      }
    });

    socket.on('chat:leave', (payload) => {
      socket.leave(`trip-chat:${String(payload?.tripId || '')}`);
    });
  });

  return io;
}

export function getIO() {
  return io;
}

/**
 * Broadcasts trip mutation events so Homepage and Host lists refresh in realtime.
 */
export function emitTripsChanged(payload = {}) {
  if (!io) return;
  io.to('trips:discovery').emit('trips:changed', {
    ...payload,
    timestamp: new Date().toISOString(),
  });
}

export function emitToUser(userId, event, payload) {
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit(event, payload);
}

export function emitToTripChat(tripId, event, payload) {
  if (!io) return;
  io.to(`trip-chat:${tripId}`).emit(event, payload);
}
