import { useId } from 'react';
import {
  BUDGET_CATEGORIES,
  CURRENCIES,
  calculateTotals,
  categoryLabel,
  formatMoney,
} from '../utils/budget';
import './budget.css';

const MAX_ITEMS = 50;

// Reusable budget editor with live totals (Member 4 - F13)
// Props: currency, items, maxParticipants, onChange({ currency, items })
export default function BudgetEditor({ currency, items, maxParticipants, onChange }) {
  const currencyId = useId();
  const totals = calculateTotals(items, maxParticipants);
  const capacity = Number(maxParticipants);
  const hasCapacity = Number.isInteger(capacity) && capacity >= 1;

  function updateItem(index, field, value) {
    onChange({
      currency,
      items: items.map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    });
  }

  function addItem() {
    if (items.length >= MAX_ITEMS) return;
    onChange({
      currency,
      items: [...items, { category: 'transport', description: '', estimatedAmount: '' }],
    });
  }

  function removeItem(index) {
    onChange({ currency, items: items.filter((_, i) => i !== index) });
  }

  return (
    <div className="budget-editor">
      <div className="budget-editor__currency">
        <label htmlFor={currencyId}>Currency</label>
        <select
          id={currencyId}
          className="pill-input"
          value={currency}
          onChange={(e) => onChange({ currency: e.target.value, items })}
        >
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {items.length === 0 && (
        <p className="budget-empty">No expenses yet. Add your first expense below.</p>
      )}

      {items.map((item, index) => (
        <div className="budget-row" key={index}>
          <select
            aria-label={`Category for expense ${index + 1}`}
            className="pill-input"
            value={item.category}
            onChange={(e) => updateItem(index, 'category', e.target.value)}
          >
            {BUDGET_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            aria-label={`Description for expense ${index + 1}`}
            className="pill-input"
            placeholder="e.g. AC bus, round trip"
            maxLength={200}
            value={item.description}
            onChange={(e) => updateItem(index, 'description', e.target.value)}
          />
          <input
            type="number"
            aria-label={`Estimated amount for expense ${index + 1}`}
            className="pill-input"
            placeholder="Amount"
            min="0"
            step="0.01"
            value={item.estimatedAmount}
            onChange={(e) => updateItem(index, 'estimatedAmount', e.target.value)}
          />
          <button
            type="button"
            className="nav-btn budget-remove"
            aria-label={`Remove expense ${index + 1}`}
            onClick={() => removeItem(index)}
          >
            ×
          </button>
        </div>
      ))}

      <button
        type="button"
        className="nav-btn"
        onClick={addItem}
        disabled={items.length >= MAX_ITEMS}
      >
        + Add Expense
      </button>

      <div className="budget-summary" aria-live="polite">
        <div>
          <span>Estimated Total</span>
          <strong>{formatMoney(totals.estimatedTotal, currency)}</strong>
        </div>
        <div>
          <span>Per Person {hasCapacity ? `(÷ ${capacity})` : ''}</span>
          <strong>
            {hasCapacity ? formatMoney(totals.estimatedPerPerson, currency) : 'Set max capacity'}
          </strong>
        </div>
      </div>

      {totals.estimatedTotal > 0 && (
        <BudgetBreakdown breakdown={totals.breakdown} currency={currency} />
      )}
    </div>
  );
}

// Category cost breakdown with percentage bars
export function BudgetBreakdown({ breakdown, currency }) {
  const rows = breakdown.filter((row) => row.total > 0);
  if (rows.length === 0) return null;

  return (
    <table className="budget-breakdown" aria-label="Expense breakdown">
      <thead>
        <tr>
          <th>Category</th>
          <th>Total</th>
          <th>Per Person</th>
          <th>Share</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.category}>
            <th scope="row">{categoryLabel(row.category)}</th>
            <td data-label="Total">{formatMoney(row.total, currency)}</td>
            <td data-label="Per person">{formatMoney(row.perPerson, currency)}</td>
            <td data-label="Share">
              <div className="budget-bar" title={`${row.percentage}%`}>
                <div style={{ width: `${row.percentage}%` }} />
              </div>
              <small>{row.percentage}%</small>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

