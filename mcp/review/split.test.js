import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitNewMoney } from './split.js';

const split = (amount, gaps, values) => {
  const { goals, groups } = splitNewMoney({
    amount,
    goalGaps: gaps.map((gap, i) => ({ name: `goal ${i}`, gap })),
    groups: values.map((value, i) => ({ name: `group ${i}`, value })),
  });
  return [goals.map(g => g.amount), groups.map(g => g.amount)];
};

test('goal gaps are filled first, in the order given', () => {
  assert.deepEqual(split(100, [30, 20], [0, 0]), [
    [30, 20],
    [25, 25],
  ]);
  assert.deepEqual(split(40, [30, 20], [0, 0]), [
    [30, 10],
    [0, 0],
  ]);
});

test('an amount smaller than the first gap leaves nothing for the rest', () => {
  assert.deepEqual(split(10, [30, 5], [0, 0]), [
    [10, 0],
    [0, 0],
  ]);
});

test('the smallest group is raised to the next, then they share', () => {
  assert.deepEqual(split(100, [], [500, 100, 150]), [[], [0, 75, 25]]);
  assert.deepEqual(split(40, [], [500, 100, 150]), [[], [0, 40, 0]]);
});

test('parts are whole units and add up to the amount', () => {
  for (const [amount, gaps, values] of [
    [100, [], [7, 7, 7]],
    [50_000, [12_345.67], [100_000.4, 3.3, 99_999.9]],
    [1, [], [0, 0, 0]],
  ]) {
    const parts = split(amount, gaps, values).flat();
    assert.equal(
      parts.reduce((sum, part) => sum + part, 0),
      amount
    );
    assert.ok(parts.every(part => Number.isInteger(part) && part >= 0));
  }
});

test('nonsense is refused rather than guessed at', () => {
  assert.throws(() => split(100, [], []), /group/);
  assert.throws(() => split(100, [-1], [0]), /gap/);
  assert.throws(() => split(100, [], [NaN]), /value/);
  assert.throws(() => split(0, [], [0]), /amount/);
  assert.throws(() => split(10.5, [], [0]), /amount/);
});
