import mongoose from 'mongoose';
import Trip from '../models/Trip.js';
import TripQuestion from '../models/TripQuestion.js';
import { emitTripsChanged } from '../config/socket.js';
import { notifyUser } from '../utils/notify.js';

const MAX_QUESTIONS_PER_USER = 10;
const ASKER_FIELDS = 'username profile.displayName profile.avatarUrl universityId';

function snippet(text, length = 80) {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function displayName(user) {
  return user?.profile?.displayName || user?.username || 'A student';
}

function formatQuestion(questionDoc, trip, viewerId) {
  const question = questionDoc.toObject ? questionDoc.toObject() : questionDoc;
  const asker = question.askerId?.profile ? question.askerId : null;

  return {
    _id: question._id,
    text: question.text,
    createdAt: question.createdAt,
    asker: {
      _id: asker?._id || question.askerId,
      displayName: displayName(asker),
      username: asker?.username || '',
      avatarUrl: asker?.profile?.avatarUrl || '',
      university: asker?.universityId?.shortName || '',
    },
    isMine: String(asker?._id || question.askerId) === String(viewerId),
    replies: (question.replies || []).map((reply) => ({
      _id: reply._id,
      text: reply.text,
      createdAt: reply.createdAt,
      authorName: displayName(reply.authorId?.profile ? reply.authorId : null),
      isHost: String(reply.authorId?._id || reply.authorId) === String(trip.hostId),
    })),
  };
}

function populateQuestion(query) {
  return query
    .populate({ path: 'askerId', select: ASKER_FIELDS, populate: { path: 'universityId', select: 'shortName' } })
    .populate({ path: 'replies.authorId', select: 'username profile.displayName' });
}

async function loadPublicTrip(req, res) {
  const { tripId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(tripId)) {
    res.status(400).json({ success: false, message: 'Invalid trip ID.' });
    return null;
  }

  const trip = await Trip.findById(tripId).select('title hostId status');
  const isHost = Boolean(trip && String(trip.hostId) === String(req.user._id));

  if (!trip || (trip.status === 'draft' && !isHost)) {
    res.status(404).json({ success: false, message: 'Trip not found.' });
    return null;
  }

  return { trip, isHost };
}

function cleanText(value, min, max, label) {
  const text = String(value ?? '').trim();
  if (text.length < min) return { error: `${label} must be at least ${min} characters.` };
  if (text.length > max) return { error: `${label} must be at most ${max} characters.` };
  return { text };
}

// GET /api/trips/:tripId/questions — Public questions and host replies (Member 3 - F11)
export async function getTripQuestions(req, res, next) {
  try {
    res.set('Cache-Control', 'private, no-store');
    const found = await loadPublicTrip(req, res);
    if (!found) return;
    const { trip, isHost } = found;

    const questions = await populateQuestion(TripQuestion.find({ tripId: trip._id })).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: {
        isHost,
        canAsk: !isHost && ['upcoming', 'ongoing'].includes(trip.status),
        questions: questions.map((q) => formatQuestion(q, trip, req.user._id)),
      },
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/trips/:tripId/questions — Any logged-in student asks a public question
export async function askQuestion(req, res, next) {
  try {
    const found = await loadPublicTrip(req, res);
    if (!found) return;
    const { trip, isHost } = found;

    if (isHost) {
      return res
        .status(400)
        .json({ success: false, message: 'You are the host. Reply to questions instead of asking one.' });
    }

    if (!['upcoming', 'ongoing'].includes(trip.status)) {
      return res.status(409).json({ success: false, message: 'Questions are closed for this trip.' });
    }

    const { text, error } = cleanText(req.body?.text, 5, 500, 'Your question');
    if (error) return res.status(400).json({ success: false, message: error });

    const asked = await TripQuestion.countDocuments({ tripId: trip._id, askerId: req.user._id });
    if (asked >= MAX_QUESTIONS_PER_USER) {
      return res.status(429).json({
        success: false,
        message: `You can ask up to ${MAX_QUESTIONS_PER_USER} questions on one trip.`,
      });
    }

    const duplicate = await TripQuestion.findOne({ tripId: trip._id, askerId: req.user._id, text });
    if (duplicate) {
      return res.status(409).json({ success: false, message: 'You have already asked this question.' });
    }

    const created = await TripQuestion.create({ tripId: trip._id, askerId: req.user._id, text });
    const question = await populateQuestion(TripQuestion.findById(created._id));

    await notifyUser({
      recipientId: trip.hostId,
      actorId: req.user._id,
      tripId: trip._id,
      type: 'trip_question',
      title: 'New question on your trip',
      message: `${displayName(req.user)} asked about "${trip.title}": "${snippet(text)}"`,
      link: `/trips/${trip._id}#questions`,
      email: true,
    });
    emitTripsChanged({ action: 'question-asked', tripId: String(trip._id) });

    res.status(201).json({
      success: true,
      message: 'Question posted. The host has been notified.',
      data: formatQuestion(question, trip, req.user._id),
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/trips/:tripId/questions/:questionId/replies — Only the host replies
export async function replyToQuestion(req, res, next) {
  try {
    const found = await loadPublicTrip(req, res);
    if (!found) return;
    const { trip, isHost } = found;
    const { questionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({ success: false, message: 'Invalid question ID.' });
    }

    if (!isHost) {
      return res.status(403).json({ success: false, message: 'Only the trip host can reply to questions.' });
    }

    const { text, error } = cleanText(req.body?.text, 1, 1000, 'Your reply');
    if (error) return res.status(400).json({ success: false, message: error });

    const updated = await TripQuestion.findOneAndUpdate(
      { _id: questionId, tripId: trip._id },
      { $push: { replies: { authorId: req.user._id, text } } },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Question not found.' });
    }

    const question = await populateQuestion(TripQuestion.findById(updated._id));

    await notifyUser({
      recipientId: updated.askerId,
      actorId: req.user._id,
      tripId: trip._id,
      type: 'trip_question_reply',
      title: 'The host replied to your question',
      message: `Reply on "${trip.title}": "${snippet(text)}"`,
      link: `/trips/${trip._id}#questions`,
      email: true,
    });
    emitTripsChanged({ action: 'question-replied', tripId: String(trip._id) });

    res.status(201).json({
      success: true,
      message: 'Reply posted. The student has been notified.',
      data: formatQuestion(question, trip, req.user._id),
    });
  } catch (error) {
    next(error);
  }
}

// DELETE /api/trips/:tripId/questions/:questionId — The asker or the host removes a question
export async function deleteQuestion(req, res, next) {
  try {
    const found = await loadPublicTrip(req, res);
    if (!found) return;
    const { trip, isHost } = found;
    const { questionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({ success: false, message: 'Invalid question ID.' });
    }

    const question = await TripQuestion.findOne({ _id: questionId, tripId: trip._id });
    if (!question) {
      return res.status(404).json({ success: false, message: 'Question not found.' });
    }

    if (!isHost && String(question.askerId) !== String(req.user._id)) {
      return res
        .status(403)
        .json({ success: false, message: 'Only the person who asked or the host can delete this question.' });
    }

    await TripQuestion.deleteOne({ _id: question._id });
    emitTripsChanged({ action: 'question-deleted', tripId: String(trip._id) });

    res.status(200).json({ success: true, message: 'Question deleted.' });
  } catch (error) {
    next(error);
  }
}
