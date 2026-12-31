export interface NewMoney {
  /** Whole currency units. */
  amount: number;
  /** What each goal due soon still lacks, in the order to fill them. */
  goalGaps?: { name: string; gap: number }[];
  /** The growth groups with what each is worth today. */
  groups: { name: string; value: number }[];
}

export interface NewMoneyParts {
  goals: { name: string; amount: number }[];
  groups: { name: string; amount: number }[];
}

/**
 * Where new money goes: first into the goals' gaps in the order given, then into the smallest growth
 * group until it matches the next, and so on. Whole currency units that add up to `amount`.
 *
 * `mcp/review/tools.js` runs this file in Node as it is: types only, and no `@/` import.
 */
export function splitNewMoney({ amount, goalGaps = [], groups }: NewMoney): NewMoneyParts {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('amount must be a whole number above 0');
  }
  if (groups.length === 0) throw new Error('Name at least one growth group');
  goalGaps.forEach(({ name, gap }) => check(name, 'gap', gap));
  groups.forEach(({ name, value }) => check(name, 'value', value));

  let left = amount;
  const goals = goalGaps.map(({ name, gap }) => {
    const part = Math.min(left, Math.ceil(gap));
    left -= part;
    return { name, amount: part };
  });

  // The level that `left` raises the smallest groups to: take in the next one while it is below it.
  const sorted = groups.map(group => group.value).sort((a, b) => a - b);
  let level = 0;
  let held = 0;
  for (const [i, value] of sorted.entries()) {
    if (i > 0 && value >= level) break;
    held += value;
    level = (held + left) / (i + 1);
  }
  const exact = groups.map(({ value }) => (left === 0 ? 0 : Math.max(0, level - value)));
  const parts = exact.map(Math.floor);
  // Units lost to rounding go to the largest remainders.
  const byRemainder = exact.map((_, i) => i).sort((a, b) => (exact[b] % 1) - (exact[a] % 1));
  let spare = left - parts.reduce((sum, part) => sum + part, 0);
  for (const i of byRemainder) {
    if (spare <= 0) break;
    parts[i]++;
    spare--;
  }
  return { goals, groups: groups.map(({ name }, i) => ({ name, amount: parts[i] })) };
}

function check(name: string, key: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`"${name}" needs a ${key} of 0 or more`);
  }
}
