import './config/env.js';
import http from 'http';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { emitTripsChanged, initSocket } from './config/socket.js';
import Trip from './models/Trip.js';
import { ensureDefaultUniversities } from './utils/ensureDefaultUniversities.js';

const PORT = process.env.PORT || 5001;

let server;
let tripChangeStream;

function startTripChangeStream() {
  try {
    tripChangeStream = Trip.watch([], { fullDocument: 'updateLookup' });
    tripChangeStream.on('change', (change) => {
      emitTripsChanged({
        action: change.operationType || 'changed',
        tripId: change.documentKey?._id ? String(change.documentKey._id) : undefined,
      });
    });
    tripChangeStream.on('error', (err) => {
      console.warn('MongoDB Trip change stream paused:', err.message);
    });
  } catch (err) {
    console.warn('MongoDB Trip change stream unavailable:', err.message);
  }
}

async function startServer() {
  try {
    await connectDB();
    await ensureDefaultUniversities();

    server = http.createServer(app);
    initSocket(server);
    startTripChangeStream();

    server.listen(PORT, () => {
      console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`${signal} received. Shutting down gracefully...`);
  if (tripChangeStream) {
    await tripChangeStream.close().catch(() => {});
  }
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
