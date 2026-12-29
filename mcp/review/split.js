/**
 * Where new money goes: first into the goals' gaps in the order given, then into the smallest growth
 * group until it matches the next, and so on. Whole currency units that add up to `amount`.
 */
export function splitNewMoney({ amount, goalGaps = [], groups }) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('amount must be a whole number above 0');
  }
  if (groups.length === 0) throw new Error('Name at least one growth group');
  check(goalGaps, 'gap');
  check(groups, 'value');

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

function check(rows, key) {
  for (const row of rows) {
    if (!Number.isFinite(row[key]) || row[key] < 0) {
      throw new Error(`"${row.name}" needs a ${key} of 0 or more`);
    }
  }
}
