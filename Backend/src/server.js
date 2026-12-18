import './config/env.js';
import { once } from 'node:events';
import http from 'http';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { emitTripsChanged, initSocket } from './config/socket.js';
import Trip from './models/Trip.js';
import TripParticipant from './models/TripParticipant.js';
import { ensureDefaultUniversities } from './utils/ensureDefaultUniversities.js';

const PORT = process.env.PORT || 5001;

let server;
const changeStreams = [];

function watchTripChanges(model) {
  try {
    const stream = model.watch();
    changeStreams.push(stream);
    stream.on('change', (change) => {
      if (model === TripParticipant) {
        // Refresh through authenticated endpoints without broadcasting request or user IDs.
        emitTripsChanged({ action: 'participation-changed' });
        return;
      }
      emitTripsChanged({
        action: change.operationType || 'changed',
        tripId: change.documentKey?._id ? String(change.documentKey._id) : undefined,
      });
    });
    stream.on('error', (err) => {
      console.warn(`MongoDB ${model.modelName} change stream paused:`, err.message);
    });
  } catch (err) {
    console.warn(`MongoDB ${model.modelName} change stream unavailable:`, err.message);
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
    watchTripChanges(Trip);
    watchTripChanges(TripParticipant);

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
