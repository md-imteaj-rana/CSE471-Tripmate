import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getMyJoinRequests, requestToJoin, withdrawJoinRequest } from '../api/tripApi';
import { useAuth } from '../context/authHelpers';
import { useRemoteData } from '../hooks/useRemoteData';
import Loading from './Loading';

const CLOSED_LABELS = {
  Full: 'TRIP FULL',
  Closed: 'REGISTRATION CLOSED',
  Cancelled: 'TRIP CANCELLED',
};

export default function JoinRequestButton({ trip, onRefresh }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const dialogRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const isHost = Boolean(user && String(trip.hostId) === String(user._id));

  const loadRequest = useCallback(() => getMyJoinRequests(trip._id), [trip._id]);
  const { data, loading, error: lookupError, refresh } = useRemoteData(isHost ? null : loadRequest, trip);
  const request = data?.[0];

  useEffect(() => {
    if (confirmOpen) dialogRef.current?.showModal();
  }, [confirmOpen]);

  async function handleConfirm() {
    setBusy(true);
    setError('');
    try {
      const result = await requestToJoin(trip._id);
      navigate('/', { replace: true, state: { requestNotice: result.message } });
    } catch (err) {
      setError(err.message);
      setConfirmOpen(false);
      onRefresh?.();
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdraw() {
    setBusy(true);
    setError('');
    try {
      const result = await withdrawJoinRequest(request._id);
      setMessage(result.message);
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (isHost) {
    return (
      <div className="join-box">
        <p className="join-note">You are the host of this trip.</p>
        <Link to={`/host-requests?trip=${trip._id}`} className="nav-btn auth-link-btn">
          Review Join Requests
        </Link>
      </div>
    );
  }

  if (loading && !data && !busy) {
    return <Loading>Checking your request…</Loading>;
  }

  if (lookupError && !busy) {
    return (
      <div className="alert alert--error" role="alert">
        <p>{lookupError}</p>
        <button className="nav-btn" type="button" onClick={refresh}>Retry</button>
      </div>
    );
  }

  const status = request?.status;
  const canRequest = trip.availabilityStatus === 'Open';

  return (
    <div className="join-box">
      {loading && !busy && <Loading>Updating request status…</Loading>}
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
          <p className="join-note">Waiting for host approval.</p>
          <button type="button" className="nav-btn" disabled={busy || loading} onClick={handleWithdraw}>
            {busy ? <Loading>Withdrawing…</Loading> : 'Withdraw Request'}
          </button>
        </>
      )}

      {status === 'accepted' && (
        <>
          <button type="button" className="btn-primary" disabled>
            YOU&apos;RE IN
          </button>
          <p className="join-note">The host accepted your request.</p>
          <Link to={`/my-trips/${trip._id}`} className="nav-btn auth-link-btn">
            Open Private Trip Details
          </Link>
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
            disabled={!canRequest || busy || loading}
            onClick={() => setConfirmOpen(true)}
          >
            {canRequest ? 'REQUEST TO JOIN' : CLOSED_LABELS[trip.availabilityStatus] || 'NOT AVAILABLE'}
          </button>
          {canRequest && (
            <p className="join-note">
              Your request goes to the host. Private trip details are shared only after acceptance.
            </p>
          )}
          {message && <p className="join-note">{message}</p>}
        </>
      )}

      <Link to="/my-requests" className="join-link">
        View all my requests
      </Link>

      {confirmOpen && (
        <dialog
          ref={dialogRef}
          className="modal"
          aria-labelledby="join-modal-title"
          onCancel={(event) => {
            if (busy) event.preventDefault();
            else setConfirmOpen(false);
          }}
          onClick={(event) => {
            if (!busy && event.target === event.currentTarget) setConfirmOpen(false);
          }}
        >
          <div className="modal-content">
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
                {busy ? <Loading>Sending…</Loading> : 'CONFIRM REQUEST'}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
