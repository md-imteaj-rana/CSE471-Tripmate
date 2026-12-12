import './config/env.js';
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

async function startServer() {
  try {
    await connectDB();
    await ensureDefaultUniversities();

    server = http.createServer(app);
    initSocket(server);
    watchTripChanges(Trip);
    watchTripChanges(TripParticipant);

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
