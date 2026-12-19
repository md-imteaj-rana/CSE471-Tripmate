import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import { formatNotification } from '../utils/notify.js';

// GET /api/notifications — The logged-in user's latest notifications (Member 3 - F11)
export async function getMyNotifications(req, res, next) {
  try {
    res.set('Cache-Control', 'private, no-store');
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipientId: req.user._id }).sort({ createdAt: -1 }).limit(limit),
      Notification.countDocuments({ recipientId: req.user._id, isRead: false }),
    ]);

    res.status(200).json({
      success: true,
      data: { unreadCount, notifications: notifications.map(formatNotification) },
    });
  } catch (error) {
    next(error);
  }
}

// PATCH /api/notifications/:notificationId/read — Mark one of your notifications as read
export async function markNotificationRead(req, res, next) {
  try {
    const { notificationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(notificationId)) {
      return res.status(400).json({ success: false, message: 'Invalid notification ID.' });
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: notificationId, recipientId: req.user._id },
      { isRead: true, readAt: new Date() },
      { returnDocument: 'after' }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }

    res.status(200).json({ success: true, data: formatNotification(notification) });
  } catch (error) {
    next(error);
  }
}

// PATCH /api/notifications/read-all — Mark all of your notifications as read
export async function markAllNotificationsRead(req, res, next) {
  try {
    const result = await Notification.updateMany(
      { recipientId: req.user._id, isRead: false },
      { isRead: true, readAt: new Date() }
    );

    res.status(200).json({ success: true, data: { updated: result.modifiedCount || 0 } });
  } catch (error) {
    next(error);
  }
}
