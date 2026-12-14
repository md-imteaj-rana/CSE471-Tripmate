import { useEffect, useState } from 'react';
import { checkTripHolidays } from '../api/tripApi';

function formatHolidayDate(dateStr) {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * HolidayCheckBox — Member 2, Module 3 (F8: Trip Date and Holiday Checker)
 * Calls the backend holiday endpoint when both startAt and endAt are selected.
 * Shows overlapping Bangladesh public holidays or a graceful fallback if unavailable;
 * never blocks creating or saving a trip.
 */
export default function HolidayCheckBox({ startAt, endAt }) {
  const [retryCount, setRetryCount] = useState(0);
  const [state, setState] = useState({ key: '', data: null, error: '' });

  const hasValidRange = Boolean(startAt && endAt && endAt >= startAt);
  const requestKey = hasValidRange ? `${startAt}|${endAt}|${retryCount}` : '';

  useEffect(() => {
    if (!hasValidRange) return;

    let cancelled = false;

    checkTripHolidays(startAt, endAt, 'BD')
      .then((data) => {
        if (!cancelled) {
          setState({ key: requestKey, data, error: '' });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({
            key: requestKey,
            data: null,
            error:
              'Public holiday lookup is temporarily unavailable. You can still create or save your trip normally.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [hasValidRange, requestKey, startAt, endAt]);

  if (!hasValidRange) {
    return null;
  }

  const loading = state.key !== requestKey;

  if (loading) {
    return (
      <div className="holiday-box" role="status" aria-live="polite">
        Checking Bangladesh public holidays for {formatHolidayDate(startAt)} –{' '}
        {formatHolidayDate(endAt)}...
      </div>
    );
  }

  if (state.error || !state.data?.available) {
    return (
      <div className="holiday-box holiday-box--fallback" role="status" aria-live="polite">
        <div className="holiday-box__row">
          <span>
            {state.data?.fallbackMessage || state.error}
          </span>
          <button
            type="button"
            className="nav-btn"
            onClick={() => setRetryCount((n) => n + 1)}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (state.data.hasOverlap) {
    return (
      <div className="holiday-box holiday-box--overlap" role="status" aria-live="polite">
        <strong>
          Public holiday overlap found ({state.data.holidays.length}):
        </strong>
        <ul className="holiday-list">
          {state.data.holidays.map((holiday) => (
            <li key={`${holiday.date}-${holiday.name}`}>
              <strong>{formatHolidayDate(holiday.date)}</strong> — {holiday.name}
              {holiday.localName ? ` (${holiday.localName})` : ''}
            </li>
          ))}
        </ul>
        <p className="holiday-box__note">
          Heads up for planning! You can still post or save your trip on these dates.
        </p>
      </div>
    );
  }

  return (
    <div className="holiday-box holiday-box--clear" role="status" aria-live="polite">
      No Bangladesh public holidays overlap {formatHolidayDate(startAt)} –{' '}
      {formatHolidayDate(endAt)}.
    </div>
  );
}
