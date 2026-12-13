// Pure helpers for My Trips (Member 4 - F14). Kept free of database access so they are easy to test.

const TIME_ZONE = 'Asia/Dhaka';

/**
 * Groups a trip into one of the four My Trips tabs using lifecycle status and dates.
 * Drafts are shown with Upcoming (host only) so a host can still find unpublished trips.
 */
export function getTripCategory(trip, now = new Date()) {
  if (trip.status === 'cancelled') return 'cancelled';
  if (trip.status === 'completed') return 'completed';

  const start = new Date(trip.startAt);
  const end = new Date(trip.endAt);
  end.setHours(23, 59, 59, 999);

  if (trip.status === 'draft') return 'upcoming';
  if (trip.status === 'ongoing') return now > end ? 'completed' : 'ongoing';
  // status === 'upcoming'
  if (now > end) return 'completed';
  if (now >= start) return 'ongoing';
  return 'upcoming';
}

export function formatPayment(paymentDoc) {
  if (!paymentDoc) return null;
  const payment = paymentDoc.toObject ? paymentDoc.toObject() : paymentDoc;
  const amountDue = Number(payment.amountDue) || 0;
  const amountPaid = Number(payment.amountPaid) || 0;
  return {
    amountDue,
    amountPaid,
    remainingAmount: Math.max(0, amountDue - amountPaid),
    status: payment.status,
    note: payment.note || '',
    lastUpdatedAt: payment.lastUpdatedAt || payment.updatedAt || null,
  };
}

function dateOnlyInDhaka(value) {
  // en-CA gives YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value));
}

function addDays(dateString, days) {
  const [y, m, d] = dateString.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return next.toISOString().slice(0, 10);
}

/**
 * Builds the single all-day Google Calendar event for an accepted trip.
 * Private logistics and payment details are intentionally NOT copied into the event.
 * Google treats the all-day end date as exclusive, so we add one day.
 */
export function buildCalendarEvent(trip, hostName, appUrl) {
  const startDate = dateOnlyInDhaka(trip.startAt);
  const endDate = addDays(dateOnlyInDhaka(trip.endAt), 1);
  const lines = [`TripMate trip hosted by ${hostName || 'a TripMate student'}.`];
  if (appUrl) lines.push(`Trip details (login required): ${appUrl}/my-trips/${trip._id}`);

  return {
    summary: trip.title,
    location: trip.destination?.name || '',
    description: lines.join('\n'),
    start: { date: startDate },
    end: { date: endDate },
  };
}

function text(value, max = 1000) {
  return String(value ?? '').trim().slice(0, max);
}

function dateOrNull(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Normalises host-entered private logistics so only known, trimmed fields are stored. */
export function sanitizePrivateDetails(input = {}) {
  const t = input?.transport || {};
  const a = input?.accommodation || {};
  return {
    transport: {
      mode: text(t.mode, 100),
      departureCity: text(t.departureCity, 100),
      departureAt: dateOrNull(t.departureAt),
      meetingPoint: text(t.meetingPoint, 200),
      returnAt: dateOrNull(t.returnAt),
      note: text(t.note),
    },
    accommodation: {
      name: text(a.name, 150),
      location: text(a.location, 200),
      checkInAt: dateOrNull(a.checkInAt),
      checkOutAt: dateOrNull(a.checkOutAt),
      roomType: text(a.roomType, 100),
      note: text(a.note),
    },
    paymentInstructions: text(input?.paymentInstructions),
  };
}
