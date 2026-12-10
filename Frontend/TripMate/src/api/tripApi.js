// Simple API helper to talk to the Express backend (proxied to http://127.0.0.1:5001)

async function parseJsonSafely(response) {
  const text = await response.text();
  if (!text) {
    return {
      message: 'Cannot reach the backend server. Please make sure "npm run dev" is running inside Backend.',
    };
  }
  try {
    return JSON.parse(text);
  } catch {
    return { message: 'Received an invalid response from the backend server.' };
  }
}

export async function createTrip(tripData) {
  const response = await fetch('/api/trips', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tripData),
  });

  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to save trip.');
  }
  return result;
}

export async function getTrips() {
  const response = await fetch('/api/trips');
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to load trips.');
  }
  return result.data || [];
}

// ---- Budget & Expense Calculator (Member 4 - F13) ----

export async function getTripBudget(tripId) {
  const response = await fetch(`/api/trips/${tripId}/budget`);
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to load budget.');
  }
  return result.data;
}

export async function saveTripBudget(tripId, budget) {
  const response = await fetch(`/api/trips/${tripId}/budget`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ budget }),
  });
  const result = await parseJsonSafely(response);
  if (!response.ok) {
    throw new Error(result.message || 'Failed to save budget.');
  }
  return result.data;
}
