import { useCallback, useState } from 'react';
import { getTripReviews, submitTripReview } from '../api/tripApi';
import { useRemoteData } from '../hooks/useRemoteData';
import { formatDate } from '../utils/format';
import Loading from './Loading';

export function Stars({ value }) {
  return (
    <span className="stars" aria-label={`${value} out of 5 stars`}>
      {'★'.repeat(value)}
      {'☆'.repeat(5 - value)}
    </span>
  );
}

/** Reviews of the host for one trip (F16). Participants can submit once the trip is completed. */
export default function TripReviewsPanel({ tripId, onSubmitted }) {
  const load = useCallback(() => getTripReviews(tripId), [tripId]);
  const { data, loading, error, refresh } = useRemoteData(load);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (rating < 1) {
      setFormError('Please choose a rating from 1 to 5 stars.');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      const result = await submitTripReview(tripId, rating, comment);
      setNotice(result.message);
      refresh();
      onSubmitted?.();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="my-trip__card">
      <h2 className="my-trips__section-title">Host Reviews</h2>
      {loading && <Loading />}
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          {notice && <p role="status">{notice}</p>}
          {data.canReview && (
            <form className="review-form" onSubmit={submit}>
              <p>How was your host on this trip?</p>
              <div className="review-form__stars" role="radiogroup" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={rating === n}
                    className={`star-btn${n <= rating ? ' star-btn--on' : ''}`}
                    onClick={() => setRating(n)}
                  >
                    {n <= rating ? '★' : '☆'}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                maxLength={1000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Optional comment about the host..."
              />
              {formError && <p role="alert">{formError}</p>}
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Submitting...' : 'SUBMIT REVIEW'}
              </button>
            </form>
          )}
          {!data.canReview && data.reason && <p className="my-trips__muted">{data.reason}</p>}
          {data.myReview && (
            <p>
              Your review: <Stars value={data.myReview.rating} />
              {data.myReview.comment ? ` — ${data.myReview.comment}` : ''}
            </p>
          )}
          {data.reviews.length === 0 ? (
            <p className="my-trips__muted">No reviews yet for this trip.</p>
          ) : (
            <ul className="review-list">
              {data.reviews.map((r) => (
                <li key={r._id}>
                  <Stars value={r.rating} /> <strong>{r.reviewer}</strong>{' '}
                  <span className="my-trips__muted">{formatDate(r.createdAt)}</span>
                  {r.comment && <p>{r.comment}</p>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
