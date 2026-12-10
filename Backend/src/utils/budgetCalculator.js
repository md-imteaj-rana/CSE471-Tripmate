// Trip Budget & Expense Calculator (Member 4 - F13)
// All maths is done in integer minor units (e.g. paisa) to avoid floating-point rounding errors.

export const BUDGET_CATEGORIES = ['transport', 'accommodation', 'food', 'activities', 'miscellaneous'];

export const MAX_BUDGET_ITEMS = 50;
const MAX_AMOUNT = 1_000_000_000; // 1 billion per item
const MAX_DESCRIPTION_LENGTH = 200;

const toMinor = (amount) => Math.round(amount * 100);
const fromMinor = (minor) => minor / 100;

/**
 * Validates and cleans the budget sent by the browser, then calculates totals.
 * Returns { error } when invalid, otherwise { budget, breakdown }.
 */
export function buildBudget(input, maxParticipants) {
  if (!input || typeof input !== 'object') {
    return { error: 'Budget data is required.' };
  }

  const currency = String(input.currency || 'BDT').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    return { error: 'Currency must be a 3-letter code such as BDT.' };
  }

  const rawItems = input.items ?? [];
  if (!Array.isArray(rawItems)) {
    return { error: 'Budget items must be a list.' };
  }
  if (rawItems.length > MAX_BUDGET_ITEMS) {
    return { error: `A budget can have at most ${MAX_BUDGET_ITEMS} expense items.` };
  }

  const capacity = Number(maxParticipants);
  if (!Number.isInteger(capacity) || capacity < 1) {
    return { error: 'The trip needs a valid max capacity before a per-person budget can be calculated.' };
  }

  const items = [];
  for (let i = 0; i < rawItems.length; i += 1) {
    const raw = rawItems[i] || {};
    const row = `Expense item ${i + 1}`;

    const category = String(raw.category || '').trim().toLowerCase();
    if (!BUDGET_CATEGORIES.includes(category)) {
      return { error: `${row}: category must be one of ${BUDGET_CATEGORIES.join(', ')}.` };
    }

    const description = String(raw.description ?? '').trim();
    if (!description) {
      return { error: `${row}: please enter a description.` };
    }
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      return { error: `${row}: description must be at most ${MAX_DESCRIPTION_LENGTH} characters.` };
    }

    const amount = Number(raw.estimatedAmount);
    if (raw.estimatedAmount === '' || raw.estimatedAmount === null || !Number.isFinite(amount)) {
      return { error: `${row}: estimated amount must be a number.` };
    }
    if (amount < 0) {
      return { error: `${row}: estimated amount cannot be negative.` };
    }
    if (amount > MAX_AMOUNT) {
      return { error: `${row}: estimated amount is too large.` };
    }
    if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
      return { error: `${row}: estimated amount can have at most 2 decimal places.` };
    }

    items.push({ category, description, estimatedAmount: fromMinor(toMinor(amount)) });
  }

  const totalMinor = items.reduce((sum, item) => sum + toMinor(item.estimatedAmount), 0);
  const perPersonMinor = Math.round(totalMinor / capacity);

  const breakdown = BUDGET_CATEGORIES.map((category) => {
    const subtotalMinor = items
      .filter((item) => item.category === category)
      .reduce((sum, item) => sum + toMinor(item.estimatedAmount), 0);
    return {
      category,
      total: fromMinor(subtotalMinor),
      perPerson: fromMinor(Math.round(subtotalMinor / capacity)),
      percentage: totalMinor === 0 ? 0 : Math.round((subtotalMinor / totalMinor) * 1000) / 10,
    };
  });

  return {
    budget: {
      currency,
      items,
      estimatedTotal: fromMinor(totalMinor),
      estimatedPerPerson: fromMinor(perPersonMinor),
    },
    breakdown,
  };
}

/** Category breakdown for an already-saved budget (used by GET responses). */
export function getBreakdown(budget, maxParticipants) {
  const result = buildBudget(
    {
      currency: budget?.currency,
      items: (budget?.items || []).map((i) => ({
        category: i.category,
        description: i.description,
        estimatedAmount: i.estimatedAmount,
      })),
    },
    maxParticipants
  );
  return result.error ? [] : result.breakdown;
}
