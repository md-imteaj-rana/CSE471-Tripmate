import { useState } from 'react';
import { DestinationPicker } from './DestinationLocation';
import {
  cancelTrip,
  publishTrip,
  setTripRegistration,
  updateTrip,
  updateTripStatus,
} from '../api/tripApi';
import HolidayCheckBox from './HolidayCheckBox';

function toDateInputValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().split('T')[0];
}

function formatDateTime(value) {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * ManageTripPanel — Member 2, Module 2 (F6: Trip Management)
 * Host-only controls to edit trip details, publish a draft, open/close registration,
 * update lifecycle status (upcoming -> ongoing -> completed), or cancel with a reason.
 */
export default function ManageTripPanel({ trip, onTripUpdated }) {
  const [form, setForm] = useState({
    title: trip.title || '',
    description: trip.description || '',
    destinationName: trip.destination?.name || '',
    pin: trip.destination,
    startAt: toDateInputValue(trip.startAt),
    endAt: toDateInputValue(trip.endAt),
    registrationDeadline: toDateInputValue(trip.registrationDeadline),
    maxParticipants: String(trip.maxParticipants || ''),
    tripType: trip.tripType || 'leisure',
    transportMode: trip.transportPreview?.mode || '',
    transportSummary: trip.transportPreview?.summary || '',
    accommodationType: trip.accommodationPreview?.type || '',
    accommodationSummary: trip.accommodationPreview?.summary || '',
    rulesText: (trip.rules || []).join('\n'),
  });

  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const isLocked = trip.status === 'completed' || trip.status === 'cancelled';

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value, ...(name === 'destinationName' && { pin: null }) }));
    setError('');
  }

  async function runAction(actionName, apiCall) {
    setError('');
    setSuccess('');
    setBusyAction(actionName);
    try {
      const response = await apiCall();
      setSuccess(response.message || 'Trip updated.');
      onTripUpdated(response.data);
      if (actionName === 'cancel') {
        setShowCancelBox(false);
        setCancelReason('');
      }
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setBusyAction('');
    }
  }

  function handleSaveEdits(event) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (
      !form.title.trim() ||
      !form.description.trim() ||
      !form.destinationName.trim() ||
      !form.startAt ||
      !form.endAt ||
      !form.registrationDeadline ||
      !form.maxParticipants
    ) {
      setError('Please fill in all required fields (*).');
      return;
    }

    if (form.endAt < form.startAt) {
      setError('End Date must be on or after Start Date.');
      return;
    }

    if (form.registrationDeadline > form.startAt) {
      setError('Registration Deadline must be on or before Start Date.');
      return;
    }

    const rulesArray = form.rulesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    runAction('edit', () =>
      updateTrip(trip._id, {
        title: form.title.trim(),
        description: form.description.trim(),
        tripType: form.tripType,
        destination: {
          name: form.destinationName.trim(),
          country: trip.destination?.country || 'Bangladesh',
          latitude: form.pin?.latitude ?? null,
          longitude: form.pin?.longitude ?? null,
          address: form.pin?.address,
        },
        startAt: form.startAt,
        endAt: form.endAt,
        registrationDeadline: form.registrationDeadline,
        maxParticipants: Number(form.maxParticipants),
        rules: rulesArray,
        transportPreview: {
          mode: form.transportMode.trim(),
          summary: form.transportSummary.trim(),
        },
        accommodationPreview: {
          type: form.accommodationType.trim(),
          summary: form.accommodationSummary.trim(),
        },
      })
    );
  }

  function handleConfirmCancel(event) {
    event.preventDefault();
    if (cancelReason.trim().length < 5) {
      setError('Please enter a cancellation reason (at least 5 characters).');
      return;
    }
    runAction('cancel', () => cancelTrip(trip._id, cancelReason.trim()));
  }

  return (
    <div className="manage-panel">
      <div>
        <h3 className="manage-panel__title">Manage Trip</h3>
        <p className="manage-panel__meta">
          Lifecycle: <strong>{trip.status}</strong> · Registration:{' '}
          <strong>{trip.registrationOpen ? 'Open' : 'Closed'}</strong> · Updated:{' '}
          {formatDateTime(trip.updatedAt)}
        </p>
        {trip.registrationClosedAt && (
          <p className="manage-panel__meta">
            Registration closed on: {formatDateTime(trip.registrationClosedAt)}
          </p>
        )}
      </div>

      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="alert alert--success" role="status" aria-live="polite">
          {success}
        </div>
      )}

      {/* Lifecycle & Registration Controls */}
      <div className="manage-actions">
        {trip.status === 'draft' && (
          <button
            type="button"
            className="btn-primary manage-btn"
            disabled={Boolean(busyAction)}
            onClick={() => runAction('publish', () => publishTrip(trip._id))}
          >
            {busyAction === 'publish' ? 'Publishing...' : 'Publish Trip'}
          </button>
        )}

        {trip.status === 'upcoming' && (
          <>
            <button
              type="button"
              className="nav-btn"
              disabled={Boolean(busyAction)}
              onClick={() =>
                runAction('registration', () =>
                  setTripRegistration(trip._id, !trip.registrationOpen)
                )
              }
            >
              {busyAction === 'registration'
                ? 'Updating...'
                : trip.registrationOpen
                  ? 'Close Registration'
                  : 'Reopen Registration'}
            </button>

            <button
              type="button"
              className="nav-btn"
              disabled={Boolean(busyAction)}
              onClick={() =>
                runAction('status', () => updateTripStatus(trip._id, 'ongoing'))
              }
            >
              {busyAction === 'status' ? 'Updating...' : 'Mark Ongoing'}
            </button>

            <button
              type="button"
              className="nav-btn"
              disabled={Boolean(busyAction)}
              onClick={() =>
                runAction('status', () => updateTripStatus(trip._id, 'completed'))
              }
            >
              Mark Completed
            </button>
          </>
        )}

        {trip.status === 'ongoing' && (
          <button
            type="button"
            className="btn-primary manage-btn"
            disabled={Boolean(busyAction)}
            onClick={() =>
              runAction('status', () => updateTripStatus(trip._id, 'completed'))
            }
          >
            {busyAction === 'status' ? 'Updating...' : 'Mark Completed'}
          </button>
        )}

        {!isLocked && (
          <button
            type="button"
            className="nav-btn manage-btn--danger"
            disabled={Boolean(busyAction)}
            onClick={() => {
              setShowCancelBox((prev) => !prev);
              setError('');
            }}
          >
            {showCancelBox ? 'Hide Cancel Form' : 'Cancel Trip'}
          </button>
        )}
      </div>

      {/* Inline Cancel Form with Required Cancellation Reason */}
      {showCancelBox && !isLocked && (
        <form className="cancel-box" onSubmit={handleConfirmCancel} noValidate>
          <div className="stacked-field">
            <label htmlFor={`cancel-reason-${trip._id}`}>
              Cancellation Reason *
            </label>
            <textarea
              id={`cancel-reason-${trip._id}`}
              className="description-textarea"
              style={{ minHeight: '72px' }}
              placeholder="Explain briefly why this trip is being cancelled..."
              required
              value={cancelReason}
              onChange={(e) => {
                setCancelReason(e.target.value);
                setError('');
              }}
            />
          </div>
          <div className="manage-actions">
            <button
              type="button"
              className="nav-btn"
              disabled={Boolean(busyAction)}
              onClick={() => setShowCancelBox(false)}
            >
              Keep Trip
            </button>
            <button
              type="submit"
              className="nav-btn manage-btn--danger"
              disabled={Boolean(busyAction)}
            >
              {busyAction === 'cancel' ? 'Cancelling...' : 'Confirm Cancel Trip'}
            </button>
          </div>
        </form>
      )}

      {trip.status === 'cancelled' && (
        <div className="alert alert--error" style={{ marginBottom: 0 }}>
          <strong>Trip Cancelled.</strong>{' '}
          {trip.cancellationReason ? `Reason: ${trip.cancellationReason}` : ''}
        </div>
      )}

      {trip.status === 'completed' && (
        <p className="manage-panel__meta">
          This trip is marked as completed. Details are locked from further editing.
        </p>
      )}

      {/* Host-Only Edit Trip Details Form */}
      {!isLocked && (
        <form className="manage-edit-form" onSubmit={handleSaveEdits} noValidate>
          <h4 className="manage-panel__subtitle">Edit Trip Details</h4>

          <div className="two-col-grid">
            <div className="stacked-field">
              <label htmlFor={`edit-title-${trip._id}`}>Trip Title *</label>
              <input
                id={`edit-title-${trip._id}`}
                type="text"
                className="pill-input"
                required
                value={form.title}
                onChange={(e) => updateField('title', e.target.value)}
              />
            </div>

            <div className="stacked-field">
              <label htmlFor={`edit-dest-${trip._id}`}>Destination *</label>
              <input
                id={`edit-dest-${trip._id}`}
                type="text"
                className="pill-input"
                required
                value={form.destinationName}
                onChange={(e) => updateField('destinationName', e.target.value)}
              />
            </div>

            <DestinationPicker
              key={form.destinationName}
              name={form.destinationName}
              country={trip.destination?.country}
              pin={form.pin}
              onChange={(pin) => updateField('pin', pin)}
            />

            <div className="stacked-field">
              <label htmlFor={`edit-start-${trip._id}`}>Start Date *</label>
              <input
                id={`edit-start-${trip._id}`}
                type="date"
                className="pill-input"
                required
                value={form.startAt}
                onChange={(e) => updateField('startAt', e.target.value)}
              />
            </div>

            <div className="stacked-field">
              <label htmlFor={`edit-end-${trip._id}`}>End Date *</label>
              <input
                id={`edit-end-${trip._id}`}
                type="date"
                className="pill-input"
                required
                min={form.startAt || undefined}
                value={form.endAt}
                onChange={(e) => updateField('endAt', e.target.value)}
              />
            </div>

            <div className="stacked-field">
              <label htmlFor={`edit-deadline-${trip._id}`}>
                Registration Deadline *
              </label>
              <input
                id={`edit-deadline-${trip._id}`}
                type="date"
                className="pill-input"
                required
                max={form.startAt || undefined}
                value={form.registrationDeadline}
                onChange={(e) =>
                  updateField('registrationDeadline', e.target.value)
                }
              />
            </div>

            <div className="stacked-field">
              <label htmlFor={`edit-capacity-${trip._id}`}>Max Capacity *</label>
              <input
                id={`edit-capacity-${trip._id}`}
                type="number"
                min={Math.max(1, trip.acceptedCount || 1)}
                className="pill-input"
                required
                value={form.maxParticipants}
                onChange={(e) => updateField('maxParticipants', e.target.value)}
              />
            </div>

            <div className="stacked-field">
              <label htmlFor={`edit-type-${trip._id}`}>Trip Type</label>
              <select
                id={`edit-type-${trip._id}`}
                className="pill-input"
                value={form.tripType}
                onChange={(e) => updateField('tripType', e.target.value)}
              >
                <option value="leisure">Leisure</option>
                <option value="beach">Beach</option>
                <option value="hill">Hill &amp; Nature</option>
                <option value="adventure">Adventure</option>
                <option value="cultural">Cultural</option>
                <option value="study">Study Tour</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="stacked-field">
              <label htmlFor={`edit-transport-mode-${trip._id}`}>
                Transport Mode
              </label>
              <input
                id={`edit-transport-mode-${trip._id}`}
                type="text"
                className="pill-input"
                placeholder="e.g. AC Bus, Train"
                value={form.transportMode}
                onChange={(e) => updateField('transportMode', e.target.value)}
              />
            </div>

            <div className="stacked-field">
              <label htmlFor={`edit-transport-summary-${trip._id}`}>
                Transport Preview
              </label>
              <input
                id={`edit-transport-summary-${trip._id}`}
                type="text"
                className="pill-input"
                value={form.transportSummary}
                onChange={(e) =>
                  updateField('transportSummary', e.target.value)
                }
              />
            </div>

            <div className="stacked-field">
              <label htmlFor={`edit-stay-type-${trip._id}`}>
                Accommodation Type
              </label>
              <input
                id={`edit-stay-type-${trip._id}`}
                type="text"
                className="pill-input"
                placeholder="e.g. Hotel, Cottage"
                value={form.accommodationType}
                onChange={(e) =>
                  updateField('accommodationType', e.target.value)
                }
              />
            </div>

            <div className="stacked-field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor={`edit-stay-summary-${trip._id}`}>
                Accommodation Preview
              </label>
              <input
                id={`edit-stay-summary-${trip._id}`}
                type="text"
                className="pill-input"
                value={form.accommodationSummary}
                onChange={(e) =>
                  updateField('accommodationSummary', e.target.value)
                }
              />
            </div>

            <div className="stacked-field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor={`edit-desc-${trip._id}`}>
                Tour Description *
              </label>
              <textarea
                id={`edit-desc-${trip._id}`}
                className="description-textarea"
                style={{ minHeight: '88px' }}
                required
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
              />
            </div>

            <div className="stacked-field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor={`edit-rules-${trip._id}`}>
                Trip Rules (one per line)
              </label>
              <textarea
                id={`edit-rules-${trip._id}`}
                className="description-textarea"
                style={{ minHeight: '72px' }}
                value={form.rulesText}
                onChange={(e) => updateField('rulesText', e.target.value)}
              />
            </div>
          </div>

          <HolidayCheckBox startAt={form.startAt} endAt={form.endAt} />

          <div className="form-actions">
            <button
              type="submit"
              className="btn-primary manage-btn"
              disabled={Boolean(busyAction)}
            >
              {busyAction === 'edit' ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
