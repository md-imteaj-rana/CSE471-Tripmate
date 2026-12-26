import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { addTripToGoogleCalendar, getMyTripDetails, updateTrip } from '../api/tripApi';
import AppShell from '../components/AppShell';
import HostPaymentPanel from '../components/HostPaymentPanel';
import Loading from '../components/Loading';
import TripReviewsPanel from '../components/TripReviewsPanel';
import { useLiveTrips } from '../hooks/useRemoteData';
import { categoryLabel, formatMoney } from '../utils/budget';
import { formatDate, formatDateTime } from '../utils/format';
import { googleClientId, requestCalendarAccessToken } from '../utils/googleCalendar';
import './myTrips.css';

const PAYMENT_LABELS = {
  unpaid: 'UNPAID',
  partially_paid: 'PARTIALLY PAID',
  paid: 'PAID',
  refunded_settled: 'REFUNDED / SETTLED',
};

function Field({ label, value }) {
  if (!value) return null;
  return (
    <div className="my-trip__field">
      <span className="my-trip__label">{label}</span>
      <span>{value}</span>
    </div>
  );
}

function durationText(startAt, endAt) {
  const days = Math.round((new Date(endAt) - new Date(startAt)) / 86400000) + 1;
  if (!Number.isFinite(days) || days < 1) return '';
  const nights = days - 1;
  return `${days} day${days === 1 ? '' : 's'}${nights ? ` / ${nights} night${nights === 1 ? '' : 's'}` : ''}`;
}

function CalendarAction({ tripId, calendar, onAdded }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [link, setLink] = useState(calendar.eventLink || '');
  const added = calendar.added;

  async function handleAdd() {
    setBusy(true);
    setError('');
    try {
      const token = await requestCalendarAccessToken();
      const result = await addTripToGoogleCalendar(tripId, token);
      setLink(result.data?.eventLink || '');
      onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!calendar.available && !added) return null;

  return (
    <div className="my-trip__calendar">
      {added ? (
        <p className="alert alert--success" role="status">
          Added to your Google Calendar{calendar.addedAt ? ` on ${formatDate(calendar.addedAt)}` : ''}.{' '}
          {link && (
            <a href={link} target="_blank" rel="noreferrer">
              Open event
            </a>
          )}
        </p>
      ) : (
        <>
          <button
            type="button"
            className="btn-primary"
            onClick={handleAdd}
            disabled={busy || !googleClientId}
            title={googleClientId ? '' : 'Set VITE_GOOGLE_CLIENT_ID to enable this'}
          >
            {busy ? <Loading>Adding…</Loading> : 'Add to Google Calendar'}
          </button>
          <p className="my-trips__muted">
            {googleClientId
              ? 'Creates one all-day event in your Google Calendar. TripMate does not keep it in sync afterwards.'
              : 'Google Calendar is not configured yet (VITE_GOOGLE_CLIENT_ID is missing).'}
          </p>
        </>
      )}
      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

function toDateTimeInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function PrivateDetailsEditor({ trip, onSaved }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({
    transportMode: trip.transport?.mode || '',
    departureCity: trip.transport?.departureCity || '',
    departureAt: toDateTimeInput(trip.transport?.departureAt),
    meetingPoint: trip.transport?.meetingPoint || '',
    returnAt: toDateTimeInput(trip.transport?.returnAt),
    transportNote: trip.transport?.note || '',
    accName: trip.accommodation?.name || '',
    accLocation: trip.accommodation?.location || '',
    checkInAt: toDateTimeInput(trip.accommodation?.checkInAt),
    checkOutAt: toDateTimeInput(trip.accommodation?.checkOutAt),
    roomType: trip.accommodation?.roomType || '',
    accNote: trip.accommodation?.note || '',
    paymentInstructions: trip.paymentInstructions || '',
  });

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError('');
    setSuccess('');
  }

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await updateTrip(trip._id, {
        privateDetails: {
          transport: {
            mode: form.transportMode,
            departureCity: form.departureCity,
            departureAt: form.departureAt || null,
            meetingPoint: form.meetingPoint,
            returnAt: form.returnAt || null,
            note: form.transportNote,
          },
          accommodation: {
            name: form.accName,
            location: form.accLocation,
            checkInAt: form.checkInAt || null,
            checkOutAt: form.checkOutAt || null,
            roomType: form.roomType,
            note: form.accNote,
          },
          paymentInstructions: form.paymentInstructions,
        },
      });
      setSuccess('Private logistics and payment instructions saved.');
      onSaved();
    } catch (err) {
      setError(err.message || 'Could not save private trip details.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="my-trip__card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h2 className="my-trips__section-title" style={{ margin: 0 }}>
          Private Logistics &amp; Payment Instructions
        </h2>
        <button
          type="button"
          className="nav-btn"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          {open ? 'Hide Editor' : 'Edit Private Details'}
        </button>
      </div>
      <p className="my-trips__muted">
        Only you and accepted participants can see these transport, accommodation, and payment instructions.
      </p>

      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="alert alert--success" role="status">
          {success}
        </div>
      )}

      {open && (
        <form className="manage-edit-form" onSubmit={handleSave}>
          <div className="two-col-grid">
            <div className="stacked-field">
              <label htmlFor="priv-t-mode">Transport Type</label>
              <input
                id="priv-t-mode"
                type="text"
                className="pill-input"
                placeholder="e.g. AC Bus"
                value={form.transportMode}
                onChange={(e) => setField('transportMode', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-t-city">Departure City</label>
              <input
                id="priv-t-city"
                type="text"
                className="pill-input"
                placeholder="e.g. Dhaka"
                value={form.departureCity}
                onChange={(e) => setField('departureCity', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-t-dep">Departure Date &amp; Time</label>
              <input
                id="priv-t-dep"
                type="datetime-local"
                className="pill-input"
                value={form.departureAt}
                onChange={(e) => setField('departureAt', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-t-ret">Return Date &amp; Time</label>
              <input
                id="priv-t-ret"
                type="datetime-local"
                className="pill-input"
                value={form.returnAt}
                onChange={(e) => setField('returnAt', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-t-meet">Meeting Point</label>
              <input
                id="priv-t-meet"
                type="text"
                className="pill-input"
                placeholder="e.g. Mohakhali Bus Counter"
                value={form.meetingPoint}
                onChange={(e) => setField('meetingPoint', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-t-note">Transport Note</label>
              <input
                id="priv-t-note"
                type="text"
                className="pill-input"
                placeholder="Bus number or seat note"
                value={form.transportNote}
                onChange={(e) => setField('transportNote', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-a-name">Accommodation Name</label>
              <input
                id="priv-a-name"
                type="text"
                className="pill-input"
                placeholder="e.g. Hotel Sea Crown"
                value={form.accName}
                onChange={(e) => setField('accName', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-a-loc">Accommodation Location</label>
              <input
                id="priv-a-loc"
                type="text"
                className="pill-input"
                placeholder="Street or landmark"
                value={form.accLocation}
                onChange={(e) => setField('accLocation', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-a-in">Check-in</label>
              <input
                id="priv-a-in"
                type="datetime-local"
                className="pill-input"
                value={form.checkInAt}
                onChange={(e) => setField('checkInAt', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-a-out">Check-out</label>
              <input
                id="priv-a-out"
                type="datetime-local"
                className="pill-input"
                value={form.checkOutAt}
                onChange={(e) => setField('checkOutAt', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-a-room">Room Type</label>
              <input
                id="priv-a-room"
                type="text"
                className="pill-input"
                placeholder="e.g. Shared Twin Room"
                value={form.roomType}
                onChange={(e) => setField('roomType', e.target.value)}
              />
            </div>
            <div className="stacked-field">
              <label htmlFor="priv-a-note">Accommodation Note</label>
              <input
                id="priv-a-note"
                type="text"
                className="pill-input"
                placeholder="Check-in contact or booking info"
                value={form.accNote}
                onChange={(e) => setField('accNote', e.target.value)}
              />
            </div>
            <div className="stacked-field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor="priv-pay">Payment Instructions (shown to accepted participants)</label>
              <textarea
                id="priv-pay"
                className="description-textarea"
                style={{ minHeight: '72px' }}
                placeholder="e.g. Send advance via bKash 017XXXXXXXX and share TrxID in group chat."
                value={form.paymentInstructions}
                onChange={(e) => setField('paymentInstructions', e.target.value)}
              />
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-primary manage-btn" disabled={saving}>
              {saving ? 'Saving...' : 'Save Private Details'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export default function MyTripDetailsPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const load = useCallback(() => getMyTripDetails(tripId), [tripId]);
  const { data, loading, error, refresh } = useLiveTrips(load);

  if (loading && !data) {
    return (
      <AppShell>
        <Loading>Loading trip information…</Loading>
      </AppShell>
    );
  }

  if (error || !data) {
    return (
      <AppShell>
        <Link to="/my-trips" className="my-trips__back">
          ← Back to My Trips
        </Link>
        <div className="alert alert--error" role="alert">
          {error || 'Trip information is unavailable.'}
        </div>
        <button type="button" className="nav-btn" onClick={() => navigate('/my-trips')}>
          Go to My Trips
        </button>
      </AppShell>
    );
  }

  const { trip, host, payment, calendar, role } = data;
  const hosting = role === 'hosting';
  const transport = trip.transport || {};
  const accommodation = trip.accommodation || {};
  const hasTransport = Object.values(transport).some(Boolean);
  const hasAccommodation = Object.values(accommodation).some(Boolean);
  const paidPercent =
    payment && payment.amountDue > 0
      ? Math.min(100, Math.round((payment.amountPaid / payment.amountDue) * 100))
      : 0;

  return (
    <AppShell>
      <title>{trip.title} | My Trips | TripMate</title>
      <Link to="/my-trips" className="my-trips__back">
        ← Back to My Trips
      </Link>

      <h1 className="page-title">{trip.title}</h1>
      <div className="trip-card__badges my-trip__badges">
        <span className={`status-badge my-trips__role my-trips__role--${role}`}>
          {hosting ? 'HOSTING' : 'ACCEPTED'}
        </span>
        <span className={`status-badge status-badge--${data.category}`}>
          {data.category.toUpperCase()}
        </span>
      </div>
      <p className="my-trips__muted">{trip.destination?.name}</p>

      <div className="alert my-trip__notice" role="note">
        {hosting
          ? 'You are the host of this trip. The following information is available only to you and accepted participants.'
          : 'You are an accepted participant in this trip. The following information is available only to the trip host and accepted participants.'}
      </div>

      <Link to={`/chats/${trip._id}`} className="nav-btn auth-link-btn" style={{ marginBottom: 16 }}>
        Open Group Chat
      </Link>

      {trip.status === 'cancelled' && (
        <div className="alert alert--error" role="alert">
          This trip was cancelled{trip.cancellationReason ? `: ${trip.cancellationReason}` : '.'}
        </div>
      )}

      <section className="my-trip__card">
        <div className="my-trip__summary">
          {trip.coverImageUrl ? (
            <img src={trip.coverImageUrl} alt={trip.destination?.name || trip.title} />
          ) : (
            <div className="trip-card__placeholder">No Photo</div>
          )}
          <div className="my-trip__fields">
            <Field label="Destination" value={trip.destination?.name} />
            <Field label="Start date" value={formatDate(trip.startAt)} />
            <Field label="Return date" value={formatDate(trip.endAt)} />
            <Field label="Duration" value={durationText(trip.startAt, trip.endAt)} />
            <Field label="Host" value={host.displayName} />
            <Field label="Host university" value={host.university} />
            <Field
              label="Participants"
              value={`${trip.acceptedCount}/${trip.maxParticipants} confirmed`}
            />
          </div>
        </div>
      </section>

      {hosting && !['completed', 'cancelled'].includes(trip.status) && (
        <PrivateDetailsEditor key={trip._id} trip={trip} onSaved={refresh} />
      )}

      <div className="my-trip__grid">
        <section className="my-trip__card">
          <h2 className="my-trips__section-title">Transportation</h2>
          {hasTransport ? (
            <>
              <Field label="Transport type" value={transport.mode} />
              <Field label="Departure city" value={transport.departureCity} />
              <Field label="Departure" value={transport.departureAt && formatDateTime(transport.departureAt)} />
              <Field label="Meeting point" value={transport.meetingPoint} />
              <Field label="Return" value={transport.returnAt && formatDateTime(transport.returnAt)} />
              <Field label="Host note" value={transport.note} />
            </>
          ) : (
            <p className="my-trips__muted">The host has not added transport details yet.</p>
          )}
        </section>

        <section className="my-trip__card">
          <h2 className="my-trips__section-title">Accommodation</h2>
          {hasAccommodation ? (
            <>
              <Field label="Name" value={accommodation.name} />
              <Field label="Location" value={accommodation.location} />
              <Field label="Check-in" value={accommodation.checkInAt && formatDateTime(accommodation.checkInAt)} />
              <Field label="Check-out" value={accommodation.checkOutAt && formatDateTime(accommodation.checkOutAt)} />
              <Field label="Room type" value={accommodation.roomType} />
              <Field label="Host note" value={accommodation.note} />
            </>
          ) : (
            <p className="my-trips__muted">The host has not added accommodation details yet.</p>
          )}
        </section>
      </div>

      {trip.itinerary.length > 0 && (
        <section className="my-trip__card">
          <h2 className="my-trips__section-title">Itinerary</h2>
          <div className="my-trip__days">
            {trip.itinerary.map((day, index) => (
              <div key={`${day.dayLabel}-${index}`} className="my-trip__day">
                <strong>
                  {day.dayLabel}
                  {day.date ? ` — ${formatDate(day.date)}` : ''}
                </strong>
                <ul>
                  {day.activities.map((activity, i) => (
                    <li key={i}>
                      {activity.startTime && <span className="my-trip__time">{activity.startTime}</span>}
                      {activity.title}
                      {activity.location ? ` (${activity.location})` : ''}
                      {activity.notes ? ` — ${activity.notes}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="my-trip__card">
        <h2 className="my-trips__section-title">Trip Budget</h2>
        <p>
          Estimated per person: <strong>{formatMoney(trip.budget.estimatedPerPerson, trip.budget.currency)}</strong>
        </p>
        {trip.budget.items.length > 0 ? (
          <ul className="my-trip__list">
            {trip.budget.items.map((item, index) => (
              <li key={index}>
                <span>
                  {categoryLabel(item.category)} — {item.description}
                </span>
                <span>{formatMoney(item.estimatedAmount, trip.budget.currency)}</span>
              </li>
            ))}
            <li className="my-trip__list-total">
              <span>Estimated total (all participants)</span>
              <span>{formatMoney(trip.budget.estimatedTotal, trip.budget.currency)}</span>
            </li>
          </ul>
        ) : (
          <p className="my-trips__muted">No budget breakdown has been added yet.</p>
        )}
      </section>

      {!hosting && (
        <section className="my-trip__card my-trip__payment">
          <h2 className="my-trips__section-title">My Payment Status</h2>
          {payment ? (
            <>
              <div className="my-trip__grid my-trip__grid--tight">
                <Field label="Amount due" value={formatMoney(payment.amountDue, trip.budget.currency)} />
                <Field label="Amount paid" value={formatMoney(payment.amountPaid, trip.budget.currency)} />
                <Field
                  label="Remaining amount"
                  value={formatMoney(payment.remainingAmount, trip.budget.currency)}
                />
                <div className="my-trip__field">
                  <span className="my-trip__label">Status</span>
                  <span className={`my-trips__pay my-trips__pay--${payment.status}`}>
                    {PAYMENT_LABELS[payment.status] || payment.status}
                  </span>
                </div>
              </div>
              <div
                className="my-trip__bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={paidPercent}
                aria-label="Share of amount due that has been paid"
              >
                <div style={{ width: `${paidPercent}%` }} />
              </div>
              <p className="my-trips__muted">
                {paidPercent}% paid
                {payment.lastUpdatedAt ? ` · last updated by host on ${formatDate(payment.lastUpdatedAt)}` : ''}
              </p>
            </>
          ) : (
            <p className="my-trips__muted">
              The host has not created your payment record yet. Please contact the host.
            </p>
          )}
          <p>
            {trip.paymentInstructions ||
              'Please contact the trip host for payment details and complete your payment outside TripMate. Your payment status will be updated by the host after the payment is received.'}
          </p>
          <p className="my-trips__muted">
            Payments are manual and happen outside TripMate. You can view your record but cannot edit it.
          </p>
        </section>
      )}

      {hosting && <HostPaymentPanel tripId={trip._id} />}

      {hosting && trip.paymentInstructions && (
        <section className="my-trip__card">
          <h2 className="my-trips__section-title">Payment Instructions (shown to participants)</h2>
          <p>{trip.paymentInstructions}</p>
        </section>
      )}

      <TripReviewsPanel tripId={trip._id} onSubmitted={refresh} />

      <section className="my-trip__card">
        <h2 className="my-trips__section-title">Host & Trip Chat</h2>
        <p>
          <strong>{host.displayName}</strong>
          {host.university ? ` · ${host.university}` : ''}
          {host.ratingSummary?.reviewCount > 0
            ? ` · ★ ${Number(host.ratingSummary.average).toFixed(1)} (${host.ratingSummary.reviewCount} reviews)`
            : ''}
          {host.travelGuideBadge?.earned ? ' · Travel Guide' : ''}
        </p>
        <Link to={`/chats/${trip._id}`} className="nav-btn">OPEN TRIP CHAT</Link>
      </section>

      {!hosting && <CalendarAction tripId={trip._id} calendar={calendar} onAdded={refresh} />}
    </AppShell>
  );
}
