import { useCallback, useState } from 'react';
import { getTripPayments, updateAttendeePayment } from '../api/tripApi';
import { useRemoteData } from '../hooks/useRemoteData';
import { formatMoney } from '../utils/budget';
import Loading from './Loading';

const STATUS_OPTIONS = [
  ['unpaid', 'Unpaid'],
  ['partially_paid', 'Partially paid'],
  ['paid', 'Paid'],
  ['refunded_settled', 'Refunded / settled'],
];

function AttendeeRow({ tripId, row, currency, onSaved }) {
  const [due, setDue] = useState(String(row.payment.amountDue));
  const [paid, setPaid] = useState(String(row.payment.amountPaid));
  const [status, setStatus] = useState(row.payment.status);
  const [note, setNote] = useState(row.payment.note || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  function onAmountChange(setter, nextDue, nextPaid) {
    return (e) => {
      setter(e.target.value);
      const d = Number(setter === setDue ? e.target.value : nextDue);
      const p = Number(setter === setPaid ? e.target.value : nextPaid);
      if (status !== 'refunded_settled') {
        setStatus(p <= 0 ? 'unpaid' : p >= d ? 'paid' : 'partially_paid');
      }
    };
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setError('');
    try {
      await updateAttendeePayment(tripId, row.userId, {
        amountDue: Number(due),
        amountPaid: Number(paid),
        status,
        note,
      });
      setMsg('Saved.');
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const remaining = Math.max(0, Number(due) - Number(paid)) || 0;

  return (
    <form className="pay-row" onSubmit={save}>
      <div className="pay-row__who">
        <strong>{row.displayName}</strong>
        <span className="my-trips__muted">{row.email}</span>
      </div>
      <label>
        Amount due
        <input type="number" min="0" step="0.01" value={due} onChange={onAmountChange(setDue, due, paid)} />
      </label>
      <label>
        Amount paid
        <input type="number" min="0" step="0.01" value={paid} onChange={onAmountChange(setPaid, due, paid)} />
      </label>
      <label>
        Remaining
        <output>{formatMoney(remaining, currency)}</output>
      </label>
      <label>
        Status
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUS_OPTIONS.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </label>
      <label className="pay-row__note">
        Note
        <input type="text" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. received via bKash" />
      </label>
      <button type="submit" className="nav-btn" disabled={busy}>{busy ? 'Saving...' : 'Update'}</button>
      {msg && <span className="my-trips__muted">{msg}</span>}
      {error && <span role="alert" className="pay-row__error">{error}</span>}
    </form>
  );
}

/** Host-only manual payment tracking (F15). Money is received outside TripMate. */
export default function HostPaymentPanel({ tripId }) {
  const load = useCallback(() => getTripPayments(tripId), [tripId]);
  const { data, loading, error, refresh } = useRemoteData(load);

  return (
    <section className="my-trip__card">
      <h2 className="my-trips__section-title">Attendee Payments (manual tracking)</h2>
      <p className="my-trips__muted">
        Record money you received outside TripMate. Each attendee can only see their own record.
      </p>
      {loading && <Loading />}
      {error && <p role="alert">{error}</p>}
      {data && data.attendees.length === 0 && (
        <p className="my-trips__muted">No accepted attendees yet. Accept join requests first.</p>
      )}
      {data && data.attendees.length > 0 && (
        <>
          <p>
            <strong>Total due:</strong> {formatMoney(data.totals.due, data.currency)} ·{' '}
            <strong>Collected:</strong> {formatMoney(data.totals.paid, data.currency)} ·{' '}
            <strong>Remaining:</strong> {formatMoney(data.totals.remaining, data.currency)}
          </p>
          {data.attendees.map((row) => (
            <AttendeeRow
              key={`${row.userId}-${row.payment.lastUpdatedAt}`}
              tripId={tripId}
              row={row}
              currency={data.currency}
              onSaved={refresh}
            />
          ))}
        </>
      )}
    </section>
  );
}
