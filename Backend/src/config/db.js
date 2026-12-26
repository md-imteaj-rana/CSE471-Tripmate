import mongoose from 'mongoose';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Connects to MongoDB using the configured MONGO_URI environment variable.
 * @returns {Promise<mongoose.Connection>}
 */
export async function connectDB() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI is not defined in environment variables.');
  }

  const conn = await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 10000,
    ...(process.env.VERCEL && { maxPoolSize: 10, maxIdleTimeMS: 60000 }),
  });

  console.log('Connected to MongoDB.');
  return conn.connection;
}

/**
 * Closes the active Mongoose MongoDB connection.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}

/**
 * Returns the current Mongoose connection status string.
 * @returns {string}
 */
export function getDbStatus() {
  return READY_STATES[mongoose.connection.readyState] ?? 'unknown';
}
