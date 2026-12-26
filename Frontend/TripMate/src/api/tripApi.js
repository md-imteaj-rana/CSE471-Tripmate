import { auth } from '../../firebase.config.js';
import { apiFetch } from './backend';

async function parseJsonSafely(response) {
  const text = await response.text();
  if (!text) {
    throw new Error('The TripMate server returned an empty response. Please try again.');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('The TripMate server returned an invalid response. Please try again.');
  }
}

async function getAuthHeaders(explicitToken) {
  const token = explicitToken || (auth.currentUser ? await auth.currentUser.getIdToken() : '');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ---- Authentication, Profile & Universities ----

export async function syncUserProfile(idToken, profileData = {}) {
  const response = await apiFetch('/api/auth/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders(idToken)),
    },
    body: JSON.stringify(profileData),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.data?._id) {
    const error = new Error(result.message || 'Failed to sync user profile.');
    error.code = result.code;
    throw error;
  }
  return result.data;
}

export async function getCurrentUser(explicitToken) {
  const response = await apiFetch('/api/users/me', {
    headers: await getAuthHeaders(explicitToken),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.data?._id) {
    const err = new Error(result.message || 'Failed to load current user.');
    err.code = result.code;
    throw err;
  }
  return result.data;
}

export async function updateMyProfile(profileData) {
  const response = await apiFetch('/api/users/me', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify(profileData),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to update profile.');
  }
  return result.data;
}

export async function getUniversities() {
  const response = await apiFetch('/api/universities');
  const result = await parseJsonSafely(response);
  if (!response.ok || !Array.isArray(result?.data)) {
    throw new Error(result?.message || 'Failed to load universities.');
  }
  return result.data;
}

export async function createUniversity(data) {
  const response = await apiFetch('/api/universities', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify(data),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to add university.');
  }
  return result.data;
}

// ---- Trips (Member 1 F1 Discovery + Member 2 F5 Creation) ----

// Member 1 F3 — public destination only, never private logistics.
export async function searchDestinations(name, country) {
  const query = new URLSearchParams({ q: name, country });
  const response = await apiFetch(`/api/trips/destinations?${query}`, {
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !Array.isArray(result?.data)) {
    throw new Error(result?.message || 'Location search is temporarily unavailable.');
  }
  return result.data;
}

export async function createTrip(tripData) {
  const response = await apiFetch('/api/trips', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify(tripData),
  });

  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to save trip.');
  }
  return result;
}

export async function getTrips(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== false) {
      params.set(key, String(value));
    }
  });

  const query = params.toString();
  const response = await apiFetch(`/api/trips${query ? `?${query}` : ''}`, {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !Array.isArray(result?.data)) {
    throw new Error(result?.message || 'Failed to load trips.');
  }
  return result.data;
}

export async function getTripById(tripId) {
  if (!/^[a-f\d]{24}$/i.test(tripId)) {
    throw new Error('Invalid trip ID.');
  }
  const response = await apiFetch(`/api/trips/${tripId}`, {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.data?._id) {
    throw new Error(result?.message || 'Failed to load trip.');
  }
  return result.data;
}

export async function getTripWeather(tripId) {
  const response = await apiFetch(`/api/trips/${tripId}/weather`, {
    headers: await getAuthHeaders(),
    cache: 'no-store',
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.data?.status) {
    throw new Error(result?.message || 'Could not load the forecast.');
  }
  return result.data;
}

// ---- Budget & Expense Calculator (Member 4 - F13) ----

export async function getTripBudget(tripId) {
  const response = await apiFetch(`/api/trips/${tripId}/budget`, {
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to load budget.');
  }
  return result.data;
}

export async function saveTripBudget(tripId, budget) {
  const response = await apiFetch(`/api/trips/${tripId}/budget`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify({ budget }),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to save budget.');
  }
  return result.data;
}

// ---- Trip Join Requests (Member 3 - F9) ----

export async function requestToJoin(tripId) {
  const response = await apiFetch('/api/join-requests', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify({ tripId }),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.success || !result.data?._id || result.data.tripId !== tripId) {
    throw new Error(result?.message || 'Failed to send join request.');
  }
  return result;
}

export async function getMyJoinRequests(tripId) {
  const query = tripId ? `?tripId=${encodeURIComponent(tripId)}` : '';
  const response = await apiFetch(`/api/join-requests/mine${query}`, {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !Array.isArray(result?.data)) {
    throw new Error(result?.message || 'Failed to load your join requests.');
  }
  return result.data;
}

export async function withdrawJoinRequest(requestId) {
  const response = await apiFetch(`/api/join-requests/${requestId}/withdraw`, {
    method: 'PATCH',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.success || result.data?.status !== 'withdrawn') {
    throw new Error(result?.message || 'Failed to withdraw request.');
  }
  return result;
}

// ---- Trip Management (Member 2 - F6) ----

export async function updateTrip(tripId, updates) {
  const response = await apiFetch(`/api/trips/${tripId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify(updates),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to update trip.');
  }
  return result;
}

export async function publishTrip(tripId) {
  const response = await apiFetch(`/api/trips/${tripId}/publish`, {
    method: 'PATCH',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to publish trip.');
  }
  return result;
}

export async function setTripRegistration(tripId, registrationOpen) {
  const response = await apiFetch(`/api/trips/${tripId}/registration`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify({ registrationOpen }),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to update registration status.');
  }
  return result;
}

export async function updateTripStatus(tripId, status) {
  const response = await apiFetch(`/api/trips/${tripId}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify({ status }),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to update trip status.');
  }
  return result;
}

export async function cancelTrip(tripId, cancellationReason) {
  const response = await apiFetch(`/api/trips/${tripId}/cancel`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify({ cancellationReason }),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to cancel trip.');
  }
  return result;
}

// ---- Host Join Request Management (Member 3 - F10) ----

export async function getHostJoinRequests(status = 'pending', tripId = '') {
  const params = new URLSearchParams({ status });
  if (tripId) params.set('tripId', tripId);
  const response = await apiFetch(`/api/join-requests/hosting?${params}`, {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !Array.isArray(result?.data)) {
    throw new Error(result?.message || 'Failed to load join requests for your trips.');
  }
  return result.data;
}

export async function decideJoinRequest(requestId, decision) {
  const response = await apiFetch(`/api/join-requests/${requestId}/${decision}`, {
    method: 'PATCH',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `Failed to ${decision} request.`);
  }
  return result;
}

// ---- My Trips and Participant Information (Member 4 - F14) ----

export async function getMyTrips() {
  const response = await apiFetch('/api/my-trips', {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.data?.trips) {
    throw new Error(result?.message || 'Failed to load your trips.');
  }
  return result.data;
}

export async function getMyTripDetails(tripId) {
  if (!/^[a-f\d]{24}$/i.test(tripId)) {
    throw new Error('Invalid trip ID.');
  }
  const response = await apiFetch(`/api/my-trips/${tripId}`, {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.data?.trip) {
    throw new Error(result?.message || 'Failed to load trip information.');
  }
  return result.data;
}

export async function addTripToGoogleCalendar(tripId, accessToken) {
  const response = await apiFetch(`/api/my-trips/${tripId}/calendar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify({ accessToken }),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || 'Failed to add the trip to Google Calendar.');
  }
  return result;
}

// ---- Collaborative Trip Itinerary Management (Member 2 - F7) ----

export async function getTripItinerary(tripId) {
  const response = await apiFetch(`/api/trips/${tripId}/itinerary`, {
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to load trip itinerary.');
  }
  return result.data;
}

export async function saveTripItinerary(tripId, itinerary) {
  const response = await apiFetch(`/api/trips/${tripId}/itinerary`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify({ itinerary }),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to save trip itinerary.');
  }
  return result;
}

// ---- Trip Date & Holiday Checker (Member 2 - F8) ----

export async function checkTripHolidays(startDate, endDate, country = 'BD') {
  const params = new URLSearchParams({ startDate, endDate, country });
  const response = await apiFetch(`/api/trips/holidays/check?${params.toString()}`, {
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to check public holidays.');
  }
  return result.data;
}

// ---- Public Trip Q&A and Notifications (Member 3 - F11) ----

async function sendJson(url, method, body, fallbackMessage) {
  const response = await apiFetch(url, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(await getAuthHeaders()),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || fallbackMessage);
  }
  return result;
}

export async function getTripQuestions(tripId) {
  const response = await apiFetch(`/api/trips/${tripId}/questions`, {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.data) {
    throw new Error(result?.message || 'Failed to load questions.');
  }
  return result.data;
}

export function askTripQuestion(tripId, text) {
  return sendJson(`/api/trips/${tripId}/questions`, 'POST', { text }, 'Failed to post your question.');
}

export function replyToTripQuestion(tripId, questionId, text) {
  return sendJson(
    `/api/trips/${tripId}/questions/${questionId}/replies`,
    'POST',
    { text },
    'Failed to post your reply.'
  );
}

export function deleteTripQuestion(tripId, questionId) {
  return sendJson(`/api/trips/${tripId}/questions/${questionId}`, 'DELETE', null, 'Failed to delete the question.');
}

export async function getNotifications() {
  const response = await apiFetch('/api/notifications', {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.data) {
    throw new Error(result?.message || 'Failed to load notifications.');
  }
  return result.data;
}

export function markNotificationRead(notificationId) {
  return sendJson(`/api/notifications/${notificationId}/read`, 'PATCH', null, 'Failed to update notification.');
}

export function markAllNotificationsRead() {
  return sendJson('/api/notifications/read-all', 'PATCH', null, 'Failed to update notifications.');
}

// ---- Private Trip Group Messaging (Member 3 - F12) ----

export async function getMyChats() {
  const response = await apiFetch('/api/chats', {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !Array.isArray(result?.data)) {
    throw new Error(result?.message || 'Failed to load your chats.');
  }
  return result.data;
}

export async function getTripMessages(tripId, before = '') {
  const query = before ? `?before=${encodeURIComponent(before)}` : '';
  const response = await apiFetch(`/api/trips/${tripId}/messages${query}`, {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.data) {
    throw new Error(result?.message || 'Failed to load messages.');
  }
  return result.data;
}

export async function sendTripMessage(tripId, text) {
  const result = await sendJson(`/api/trips/${tripId}/messages`, 'POST', { text }, 'Failed to send message.');
  return result.data;
}

// ---- Manual Payment Tracking (Member 4 - F15) ----

export async function getTripPayments(tripId) {
  const response = await apiFetch(`/api/trips/${tripId}/payments`, {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || 'Failed to load payment records.');
  }
  return result.data;
}

export async function updateAttendeePayment(tripId, userId, payload) {
  const response = await apiFetch(`/api/trips/${tripId}/payments/${userId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify(payload),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || 'Failed to update the payment record.');
  }
  return result;
}

// ---- Reviews, Ratings and Travel Guide Badge (Member 4 - F16) ----

export async function getTripReviews(tripId) {
  const response = await apiFetch(`/api/trips/${tripId}/reviews`, {
    cache: 'no-store',
    headers: await getAuthHeaders(),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || 'Failed to load reviews.');
  }
  return result.data;
}

export async function submitTripReview(tripId, rating, comment) {
  const response = await apiFetch(`/api/trips/${tripId}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify({ rating, comment }),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || 'Failed to submit the review.');
  }
  return result;
}
