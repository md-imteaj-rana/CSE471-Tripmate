import http from 'node:http';
import express from 'express';
import app from './src/app.js';
import { connectDB, getDbStatus } from './src/config/db.js';
import { initSocket } from './src/config/socket.js';
import { watchDatabaseChanges } from './src/config/changeStream.js';
import { ensureDefaultUniversities } from './src/utils/ensureDefaultUniversities.js';

// Concurrent requests on a cold instance share one connection attempt.
let initializing;
async function ready() {
  if (initializing) return initializing;
  if (getDbStatus() === 'connected') return;
  initializing = connectDB().then(ensureDefaultUniversities);
  try {
    await initializing;
  } finally {
    initializing = undefined;
  }
}

const handler = express();
handler.use('/api', async (req, res, next) => {
  if (req.method === 'OPTIONS') return next();
  try {
    await ready();
  } catch (error) {
    console.error('Database initialization failed', error.name);
    return res.status(503).json({ success: false, message: 'Database unavailable.' });
  }
  next();
});
handler.use(app);

// Vercel owns the listener. Each instance with connected clients watches Atlas
// so that changes from other instances reach its Socket.IO rooms.
const server = http.createServer(handler);
const io = initSocket(server, ready);
let stream;
io.on('connection', (socket) => {
  stream ??= watchDatabaseChanges();
  socket.on('disconnect', () => {
    if (io.of('/').sockets.size === 0) {
      stream?.close().catch(() => {});
      stream = undefined;
    }
  });
});

export default server;
