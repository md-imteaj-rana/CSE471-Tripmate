// Budget helpers (Member 4 - F13). Mirrors Backend/src/utils/budgetCalculator.js so the
// calculator updates instantly while typing. The backend recalculates everything on save.

export const BUDGET_CATEGORIES = [
  { value: 'transport', label: 'Transport' },
  { value: 'accommodation', label: 'Accommodation' },
  { value: 'food', label: 'Food' },
  { value: 'activities', label: 'Activities' },
  { value: 'miscellaneous', label: 'Miscellaneous' },
];

export const CURRENCIES = ['BDT', 'USD', 'EUR', 'INR'];

export function categoryLabel(value) {
  return BUDGET_CATEGORIES.find((c) => c.value === value)?.label || value;
}

const toMinor = (n) => Math.round((Number(n) || 0) * 100);

export function calculateTotals(items, maxParticipants) {
  const capacity = Math.max(1, Number(maxParticipants) || 1);
  const valid = items.filter((i) => Number.isFinite(Number(i.estimatedAmount)));
  const totalMinor = valid.reduce((sum, i) => sum + toMinor(i.estimatedAmount), 0);

  const breakdown = BUDGET_CATEGORIES.map(({ value }) => {
    const sub = valid
      .filter((i) => i.category === value)
      .reduce((sum, i) => sum + toMinor(i.estimatedAmount), 0);
    return {
      category: value,
      total: sub / 100,
      perPerson: Math.round(sub / capacity) / 100,
      percentage: totalMinor === 0 ? 0 : Math.round((sub / totalMinor) * 1000) / 10,
    };
  });

  return {
    estimatedTotal: totalMinor / 100,
    estimatedPerPerson: Math.round(totalMinor / capacity) / 100,
    breakdown,
  };
}

export function formatMoney(amount, currency = 'BDT') {
  const value = Number(amount) || 0;
  return `${currency} ${value.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

/** Returns an error message for the first invalid row, or '' when everything is valid. */
export function validateItems(items) {
  for (let i = 0; i < items.length; i += 1) {
    const { description, estimatedAmount } = items[i];
    const row = `Expense item ${i + 1}`;
    if (!String(description).trim()) return `${row}: please enter a description.`;
    if (estimatedAmount === '' || !Number.isFinite(Number(estimatedAmount))) {
      return `${row}: enter a valid amount.`;
    }
    if (Number(estimatedAmount) < 0) return `${row}: amount cannot be negative.`;
    if (Math.abs(Number(estimatedAmount) * 100 - Math.round(Number(estimatedAmount) * 100)) > 1e-6) {
      return `${row}: amount can have at most 2 decimal places.`;
    }
  }
  return '';
}

/** Converts form rows to the shape the API expects. */
export function toApiBudget(currency, items) {
  return {
    currency,
    items: items.map((i) => ({
      category: i.category,
      description: String(i.description).trim(),
      estimatedAmount: Number(i.estimatedAmount),
    })),
  };
}

