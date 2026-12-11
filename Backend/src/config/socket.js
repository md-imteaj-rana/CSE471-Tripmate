import { Server } from 'socket.io';
import { verifyFirebaseToken } from './firebase.js';
import User from '../models/User.js';

let io = null;

/**
 * Attaches Socket.IO to the HTTP server and authenticates socket connections when a token is provided.
 */
export function initSocket(httpServer) {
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
      const user = await User.findOne({ firebaseUid: decoded.uid }).select('_id role accountStatus');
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
