import { useEffect, useState } from 'react';
import { getTripItinerary, saveTripItinerary } from '../api/tripApi';
import Loading from './Loading';

function toDateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().split('T')[0];
}

// Suggests startAt + dayIndex days when adding a new day
function suggestDayDate(startAt, dayIndex) {
  if (!startAt) return '';
  const base = new Date(startAt);
  if (Number.isNaN(base.getTime())) return '';
  base.setUTCDate(base.getUTCDate() + dayIndex);
  return base.toISOString().split('T')[0];
}

function emptyActivity() {
  return { title: '', startTime: '', location: '', notes: '' };
}

/**
 * TripItineraryPanel — Member 2, Module 3 (F7: Collaborative Trip Itinerary Management)
 * Lets the host add, edit, and remove day-by-day itinerary items inside the Trip document.
 * Accepted participants read the saved itinerary in My Trip Details; public visitors see a title preview.
 */
export default function TripItineraryPanel({ trip }) {
  const [days, setDays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const isLocked = ['completed', 'cancelled'].includes(trip.status);

  useEffect(() => {
    let cancelled = false;

    getTripItinerary(trip._id)
      .then((data) => {
        if (!cancelled) {
          const loaded = (data.itinerary || []).map((day, index) => ({
            dayLabel: day.dayLabel || `Day ${index + 1}`,
            date: toDateInput(day.date),
            activities: (day.activities || []).map((a) => ({
              title: a.title || '',
              startTime: a.startTime || '',
              location: a.location || '',
              notes: a.notes || '',
            })),
          }));
          setDays(loaded);
          setError('');
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load itinerary.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [trip._id]);

  function addDay() {
    setError('');
    setSuccess('');
    setDays((prev) => [
      ...prev,
      {
        dayLabel: `Day ${prev.length + 1}`,
        date: suggestDayDate(trip.startAt, prev.length),
        activities: [emptyActivity()],
      },
    ]);
  }

  function removeDay(dayIndex) {
    setError('');
    setSuccess('');
    setDays((prev) => prev.filter((_, idx) => idx !== dayIndex));
  }

  function updateDayField(dayIndex, field, value) {
    setError('');
    setSuccess('');
    setDays((prev) =>
      prev.map((day, idx) => (idx === dayIndex ? { ...day, [field]: value } : day))
    );
  }

  function addActivity(dayIndex) {
    setError('');
    setSuccess('');
    setDays((prev) =>
      prev.map((day, idx) =>
        idx === dayIndex
          ? { ...day, activities: [...day.activities, emptyActivity()] }
          : day
      )
    );
  }

  function removeActivity(dayIndex, actIndex) {
    setError('');
    setSuccess('');
    setDays((prev) =>
      prev.map((day, idx) =>
        idx === dayIndex
          ? {
              ...day,
              activities: day.activities.filter((_, aIdx) => aIdx !== actIndex),
            }
          : day
      )
    );
  }

  function updateActivityField(dayIndex, actIndex, field, value) {
    setError('');
    setSuccess('');
    setDays((prev) =>
      prev.map((day, idx) =>
        idx === dayIndex
          ? {
              ...day,
              activities: day.activities.map((act, aIdx) =>
                aIdx === actIndex ? { ...act, [field]: value } : act
              ),
            }
          : day
      )
    );
  }

  async function handleSave(event) {
    event.preventDefault();
    setError('');
    setSuccess('');

    // Basic validation before sending to Express
    for (let i = 0; i < days.length; i += 1) {
      const label = days[i].dayLabel.trim() || `Day ${i + 1}`;
      for (let j = 0; j < days[i].activities.length; j += 1) {
        if (!days[i].activities[j].title.trim()) {
          setError(`Please enter an activity title for ${label}, activity ${j + 1}.`);
          return;
        }
      }
    }

    const payload = days.map((day, index) => ({
      dayLabel: day.dayLabel.trim() || `Day ${index + 1}`,
      date: day.date || null,
      activities: day.activities.map((a) => ({
        title: a.title.trim(),
        startTime: a.startTime.trim(),
        location: a.location.trim(),
        notes: a.notes.trim(),
      })),
    }));

    setSaving(true);
    try {
      const response = await saveTripItinerary(trip._id, payload);
      setSuccess(response.message || 'Trip itinerary saved successfully!');
    } catch (err) {
      setError(err.message || 'Could not save itinerary.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="manage-panel">
        <Loading>Loading trip itinerary…</Loading>
      </div>
    );
  }

  return (
    <form className="manage-panel" onSubmit={handleSave} noValidate>
      <div>
        <h3 className="manage-panel__title">Trip Itinerary</h3>
        <p className="manage-panel__meta">
          Plan day-by-day activities. Public visitors see day labels and activity titles; accepted
          participants see full times, locations, and notes in My Trip Details.
        </p>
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

      {isLocked && (
        <p className="manage-panel__meta">
          This trip is {trip.status}; its itinerary is read-only.
        </p>
      )}

      {days.length === 0 ? (
        <p className="manage-panel__meta">
          No itinerary days added yet. Click &ldquo;+ Add Day&rdquo; to start building the schedule.
        </p>
      ) : (
        <div className="itinerary-days">
          {days.map((day, dayIndex) => (
            <div key={dayIndex} className="itinerary-day-card">
              <div className="itinerary-day-header">
                <div className="stacked-field">
                  <label htmlFor={`itin-label-${trip._id}-${dayIndex}`}>Day Label</label>
                  <input
                    id={`itin-label-${trip._id}-${dayIndex}`}
                    type="text"
                    className="pill-input"
                    placeholder={`Day ${dayIndex + 1}`}
                    disabled={isLocked}
                    value={day.dayLabel}
                    onChange={(e) => updateDayField(dayIndex, 'dayLabel', e.target.value)}
                  />
                </div>

                <div className="stacked-field">
                  <label htmlFor={`itin-date-${trip._id}-${dayIndex}`}>Date (Optional)</label>
                  <input
                    id={`itin-date-${trip._id}-${dayIndex}`}
                    type="date"
                    className="pill-input"
                    disabled={isLocked}
                    value={day.date}
                    onChange={(e) => updateDayField(dayIndex, 'date', e.target.value)}
                  />
                </div>

                {!isLocked && (
                  <button
                    type="button"
                    className="nav-btn manage-btn--danger"
                    onClick={() => removeDay(dayIndex)}
                  >
                    Remove Day
                  </button>
                )}
              </div>

              {day.activities.length === 0 ? (
                <p className="manage-panel__meta">No activities added for this day yet.</p>
              ) : (
                <div className="itinerary-activities">
                  {day.activities.map((activity, actIndex) => (
                    <div key={actIndex} className="itinerary-activity-row">
                      <div className="two-col-grid">
                        <div className="stacked-field">
                          <label htmlFor={`act-title-${trip._id}-${dayIndex}-${actIndex}`}>
                            Activity Title *
                          </label>
                          <input
                            id={`act-title-${trip._id}-${dayIndex}-${actIndex}`}
                            type="text"
                            className="pill-input"
                            placeholder="e.g. Sunrise at Inani Beach"
                            required
                            disabled={isLocked}
                            value={activity.title}
                            onChange={(e) =>
                              updateActivityField(dayIndex, actIndex, 'title', e.target.value)
                            }
                          />
                        </div>

                        <div className="stacked-field">
                          <label htmlFor={`act-time-${trip._id}-${dayIndex}-${actIndex}`}>
                            Start Time (Optional)
                          </label>
                          <input
                            id={`act-time-${trip._id}-${dayIndex}-${actIndex}`}
                            type="text"
                            className="pill-input"
                            placeholder="e.g. 07:30 AM"
                            disabled={isLocked}
                            value={activity.startTime}
                            onChange={(e) =>
                              updateActivityField(dayIndex, actIndex, 'startTime', e.target.value)
                            }
                          />
                        </div>

                        <div className="stacked-field">
                          <label htmlFor={`act-loc-${trip._id}-${dayIndex}-${actIndex}`}>
                            Location (Optional)
                          </label>
                          <input
                            id={`act-loc-${trip._id}-${dayIndex}-${actIndex}`}
                            type="text"
                            className="pill-input"
                            placeholder="e.g. Marine Drive, Cox's Bazar"
                            disabled={isLocked}
                            value={activity.location}
                            onChange={(e) =>
                              updateActivityField(dayIndex, actIndex, 'location', e.target.value)
                            }
                          />
                        </div>

                        <div className="stacked-field">
                          <label htmlFor={`act-notes-${trip._id}-${dayIndex}-${actIndex}`}>
                            Notes (Optional)
                          </label>
                          <input
                            id={`act-notes-${trip._id}-${dayIndex}-${actIndex}`}
                            type="text"
                            className="pill-input"
                            placeholder="e.g. Meet at hotel lobby 10 mins early"
                            disabled={isLocked}
                            value={activity.notes}
                            onChange={(e) =>
                              updateActivityField(dayIndex, actIndex, 'notes', e.target.value)
                            }
                          />
                        </div>
                      </div>

                      {!isLocked && (
                        <div className="itinerary-activity-actions">
                          <button
                            type="button"
                            className="nav-btn"
                            onClick={() => removeActivity(dayIndex, actIndex)}
                          >
                            Remove Activity
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {!isLocked && (
                <div>
                  <button
                    type="button"
                    className="nav-btn"
                    onClick={() => addActivity(dayIndex)}
                  >
                    + Add Activity
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!isLocked && (
        <div className="manage-actions" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="nav-btn" onClick={addDay}>
            + Add Day
          </button>

          <button type="submit" className="btn-primary manage-btn" disabled={saving}>
            {saving ? 'Saving...' : 'Save Itinerary'}
          </button>
        </div>
      )}
    </form>
  );
}
