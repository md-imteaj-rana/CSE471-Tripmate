import './config/env.js';
import { once } from 'node:events';
import http from 'http';
import mongoose from 'mongoose';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { emitToTripChat, emitToUser, emitTripsChanged, initSocket } from './config/socket.js';
import AttendeePayment from './models/AttendeePayment.js';
import Notification from './models/Notification.js';
import Trip from './models/Trip.js';
import TripMessage from './models/TripMessage.js';
import TripParticipant from './models/TripParticipant.js';
import TripQuestion from './models/TripQuestion.js';
import TripReview from './models/TripReview.js';
import User from './models/User.js';
import { ensureDefaultUniversities } from './utils/ensureDefaultUniversities.js';
import { formatNotification } from './utils/notify.js';

const PORT = process.env.PORT || 5001;

let server;
const changeStreams = [];

function watchDatabaseChanges() {
  const tripCollections = new Set([
    Trip.collection.name,
    TripParticipant.collection.name,
    User.collection.name,
    TripQuestion.collection.name,
    AttendeePayment.collection.name,
    TripReview.collection.name,
  ]);

  try {
    // One database-level change stream syncs writes from ANY teammate's backend on shared MongoDB Atlas.
    const stream = mongoose.connection.db.watch();
    changeStreams.push(stream);

    stream.on('change', async (change) => {
      const coll = change.ns?.coll;
      const op = change.operationType || 'changed';

      if (coll === Notification.collection.name && op === 'insert' && change.fullDocument) {
        const doc = change.fullDocument;
        if (doc.recipientId) {
          emitToUser(String(doc.recipientId), 'notification:new', formatNotification(doc));
        }
        return;
      }

      if (coll === TripMessage.collection.name && op === 'insert' && change.fullDocument) {
        try {
          const doc = change.fullDocument;
          const [sender, trip] = await Promise.all([
            User.findById(doc.senderId).select('username profile.displayName profile.avatarUrl').lean(),
            Trip.findById(doc.tripId).select('hostId').lean(),
          ]);
          emitToTripChat(String(doc.tripId), 'chat:message', {
            _id: doc._id,
            tripId: doc.tripId,
            text: doc.text,
            createdAt: doc.createdAt,
            sender: {
              _id: sender?._id || doc.senderId,
              displayName: sender?.profile?.displayName || sender?.username || 'TripMate member',
              avatarUrl: sender?.profile?.avatarUrl || '',
            },
            isHost: Boolean(trip && String(doc.senderId) === String(trip.hostId)),
          });
        } catch (err) {
          console.warn('Could not broadcast chat message change:', err.message);
        }
        return;
      }

      if (tripCollections.has(coll)) {
        emitTripsChanged({
          action: `${coll}:${op}`,
          tripId: coll === Trip.collection.name && change.documentKey?._id
            ? String(change.documentKey._id)
            : undefined,
        });
      }
    });

    stream.on('error', (err) => {
      console.warn('MongoDB database change stream paused:', err.message);
    });
  } catch (err) {
    console.warn('MongoDB database change stream unavailable:', err.message);
  }
}

async function tripMateIsRunning() {
  try {
    const response = await fetch(`http://127.0.0.1:${PORT}/api/health`, {
      redirect: 'error',
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return false;
    const health = await response.json();
    return health.success === true && health.message === 'TripMate API is running' &&
      health.database === 'connected';
  } catch {
    return false;
  }
}

async function startServer() {
  try {
    // Reserve the API port before a second launch can open database connections.
    const starting = (_req, res) => res.writeHead(503).end('TripMate is starting.');
    server = http.createServer(starting);
    await once(server.listen(PORT), 'listening');

    await connectDB();
    await ensureDefaultUniversities();
    server.off('request', starting);
    server.on('request', app);
    initSocket(server);
    watchDatabaseChanges();

    console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  } catch (error) {
    if (error.code === 'EADDRINUSE' && !server?.listening) {
      if (process.env.NODE_ENV === 'development' && await tripMateIsRunning()) {
        console.log(`TripMate is already running on port ${PORT}. Keep the original server. If this terminal is watching for changes, press Ctrl+C here.`);
        return;
      }
      console.error(`Port ${PORT} is in use. Check the existing listener before starting TripMate again.`);
      process.exitCode = 1;
      return;
    }
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`${signal} received. Shutting down gracefully...`);
  await Promise.allSettled(changeStreams.map((stream) => stream.close()));
  if (server) {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  } else {
    await disconnectDB();
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
