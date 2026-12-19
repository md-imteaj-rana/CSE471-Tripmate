import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { emitToUser } from '../config/socket.js';
import { sendEmail } from './email.js';

export function formatNotification(notificationDoc) {
  const n = notificationDoc.toObject ? notificationDoc.toObject() : notificationDoc;
  return {
    _id: n._id,
    type: n.type,
    title: n.title,
    message: n.message,
    link: n.link || '',
    tripId: n.tripId,
    isRead: Boolean(n.isRead),
    createdAt: n.createdAt,
  };
}

async function emailRecipient(recipientId, title, message, link) {
  const recipient = await User.findById(recipientId).select('email profile.displayName');
  if (!recipient?.email) return;

  const appUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  await sendEmail({
    to: recipient.email,
    toName: recipient.profile?.displayName,
    subject: `TripMate: ${title}`,
    text: `${message}\n\nOpen TripMate: ${appUrl}${link || ''}\n\nYou are receiving this because you use TripMate.`,
  });
}

export async function notifyUser({
  recipientId,
  actorId = null,
  tripId = null,
  type,
  title,
  message = '',
  link = '',
  email = false,
}) {
  if (!recipientId || String(recipientId) === String(actorId)) return null;

  try {
    const notification = await Notification.create({
      recipientId,
      actorId,
      tripId,
      type,
      title,
      message,
      link,
    });

    emitToUser(recipientId, 'notification:new', formatNotification(notification));

    if (email) {
      emailRecipient(recipientId, title, message, link).catch((error) => {
        console.warn('Email alert failed:', error.message);
      });
    }

    return notification;
  } catch (error) {
    console.warn(`Could not save "${type}" notification:`, error.message);
    return null;
  }
}
