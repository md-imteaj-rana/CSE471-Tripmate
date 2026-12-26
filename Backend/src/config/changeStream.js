import mongoose from 'mongoose';
import { emitToTripChat, emitToUser, emitTripsChanged } from './socket.js';
import AttendeePayment from '../models/AttendeePayment.js';
import Notification from '../models/Notification.js';
import Trip from '../models/Trip.js';
import TripMessage from '../models/TripMessage.js';
import TripParticipant from '../models/TripParticipant.js';
import TripQuestion from '../models/TripQuestion.js';
import TripReview from '../models/TripReview.js';
import User from '../models/User.js';
import { formatNotification } from '../utils/notify.js';

export function watchDatabaseChanges() {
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
    return stream;
  } catch (err) {
    console.warn('MongoDB database change stream unavailable:', err.message);
  }
}
