import { useState } from 'react';
import { saveTripBudget } from '../api/tripApi';
import { toApiBudget, validateItems } from '../utils/budget';
import Loading from './Loading';
import BudgetEditor from './BudgetEditor';

// Budget panel shown under a saved trip (Member 4 - F13)
export default function TripBudgetPanel({ trip, onBudgetSaved }) {
  const [currency, setCurrency] = useState(trip.budget?.currency || 'BDT');
  const [items, setItems] = useState(
    (trip.budget?.items || []).map((i) => ({
      category: i.category,
      description: i.description,
      estimatedAmount: i.estimatedAmount,
    }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const locked = ['completed', 'cancelled'].includes(trip.status);

  async function handleSave() {
    setError('');
    setSuccess('');
    const problem = validateItems(items);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    try {
      const data = await saveTripBudget(trip._id, toApiBudget(currency, items));
      onBudgetSaved(trip._id, data.budget);
      setSuccess('Budget saved successfully!');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="trip-card__budget">
      {error && <div className="alert alert--error">{error}</div>}
      {success && <div className="alert alert--success">{success}</div>}

      <BudgetEditor
        currency={currency}
        items={items}
        maxParticipants={trip.maxParticipants}
        onChange={(next) => {
          setCurrency(next.currency);
          setItems(next.items);
          setSuccess('');
        }}
      />

      <div className="trip-card__budget-actions">
        {locked && <span>This trip is {trip.status}; its budget can no longer be edited.</span>}
        <button
          type="button"
          className="btn-primary"
          disabled={saving || locked}
          onClick={handleSave}
        >
          {saving ? <Loading>Saving…</Loading> : 'Save Budget'}
        </button>
      </div>
    </div>
  );
}

