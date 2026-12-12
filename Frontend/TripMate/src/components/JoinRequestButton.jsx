import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMyJoinRequests, requestToJoin, withdrawJoinRequest } from '../api/tripApi';
import { useAuth } from '../context/authHelpers';

const CLOSED_LABELS = {
  Full: 'TRIP FULL',
  Closed: 'REGISTRATION CLOSED',
  Cancelled: 'TRIP CANCELLED',
};

export default function JoinRequestButton({ trip }) {
  const { user } = useAuth();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const isHost = Boolean(user && String(trip.hostId) === String(user._id));

  useEffect(() => {
    if (isHost) return undefined;
    let cancelled = false;

    getMyJoinRequests(trip._id)
      .then((data) => {
        if (!cancelled) setRequest(data[0] || null);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [trip._id, isHost]);

  async function handleConfirm() {
    setBusy(true);
    setError('');
    try {
      const result = await requestToJoin(trip._id);
      setRequest(result.data);
      setMessage(result.message);
      setConfirmOpen(false);
    } catch (err) {
      setError(err.message);
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdraw() {
    setBusy(true);
    setError('');
    try {
      const result = await withdrawJoinRequest(request._id);
      setRequest(result.data);
      setMessage(result.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (isHost) {
    return <p className="join-note">You are the host of this trip.</p>;
  }

  if (loading) {
    return <p className="join-note">Checking your request...</p>;
  }

  const status = request?.status;
  const canRequest = trip.availabilityStatus === 'Open';

  return (
    <div className="join-box">
      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}

      {status === 'pending' && (
        <>
          <button type="button" className="btn-primary" disabled>
            REQUEST SENT
          </button>
          <p className="join-note">{message || 'Waiting for host approval.'}</p>
          <button type="button" className="nav-btn" disabled={busy} onClick={handleWithdraw}>
            {busy ? 'Withdrawing...' : 'Withdraw Request'}
          </button>
        </>
      )}

      {status === 'accepted' && (
        <>
          <button type="button" className="btn-primary" disabled>
            YOU&apos;RE IN
          </button>
          <p className="join-note">The host accepted your request.</p>
        </>
      )}

      {status === 'rejected' && (
        <>
          <button type="button" className="btn-primary" disabled>
            REQUEST DECLINED
          </button>
          <p className="join-note">The host declined your request for this trip.</p>
        </>
      )}

      {(!status || status === 'withdrawn') && (
        <>
          <button
            type="button"
            className="btn-primary"
            disabled={!canRequest || busy}
            onClick={() => setConfirmOpen(true)}
          >
            {canRequest ? 'REQUEST TO JOIN' : CLOSED_LABELS[trip.availabilityStatus] || 'NOT AVAILABLE'}
          </button>
          {message && <p className="join-note">{message}</p>}
        </>
      )}

      <Link to="/my-requests" className="join-link">
        View all my requests
      </Link>

      {confirmOpen && (
        <div className="modal-backdrop" onClick={() => !busy && setConfirmOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="join-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="join-modal-title">Request to Join Trip?</h2>
            <p>
              Your request for <strong>{trip.title}</strong> will be sent to the host. Private trip
              details are shared only after the host accepts it.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="nav-btn"
                disabled={busy}
                onClick={() => setConfirmOpen(false)}
              >
                CANCEL
              </button>
              <button type="button" className="btn-primary" disabled={busy} onClick={handleConfirm}>
                {busy ? 'Sending...' : 'CONFIRM REQUEST'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
