import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forwardGrowth, testCategory } from './backtest.js';

const START = 2013 * 12 + 11;
const LAST = 2026 * 12 + 10;
/** NAVs from a monthly rate that may depend on the month. */
const fund = (schemeCode, rate, end = LAST) => {
  const months = new Map();
  let nav = 100;
  for (let month = START; month <= end; month++) {
    months.set(month, nav);
    nav *= 1 + rate(month);
  }
  return { schemeCode, name: `Fund ${schemeCode}`, months };
};
const ten = rate => Array.from({ length: 10 }, (_, i) => fund(i + 1, month => rate(i, month)));
const flat = fund(99, () => 0.004).months;

test('a fund that closes earns the median of its peers afterwards', () => {
  const from = START + 60;
  const closed = fund(1, () => 0.02, from + 2);
  const peers = [closed, fund(2, () => 0.01), fund(3, () => 0.01), fund(4, () => 0.03)];
  const growth = forwardGrowth(closed, peers, from, 12);
  assert.ok(Math.abs(growth - 1.02 ** 2 * 1.01 ** 10) < 1e-9);
});

test('winners that keep winning pass', () => {
  const { dates, pass } = testCategory(
    ten(i => 0.005 + i * 0.001),
    flat,
    LAST
  );
  assert.equal(pass, true);
  // Year ends 2018 to 2022: a 3-year window from the end of 2023 is past the last month.
  assert.deepEqual(
    dates.filter(d => d.years === 3).map(d => d.year),
    [2018, 2019, 2020, 2021, 2022]
  );
  assert.equal(dates.filter(d => d.years === 1).length, 7);
});

test('winners that fall behind after every ranking fail', () => {
  const turn = 2018 * 12 + 11;
  const funds = ten((i, month) => 0.01 + (month < turn ? i : -i * 3) * 0.0005);
  const first = testCategory(funds, flat, LAST).dates.find(d => d.year === 2018 && d.years === 3);
  assert.ok(first.top < first.median);
});

test('losing to the index fund alone is a fail', () => {
  const strong = fund(99, () => 0.05).months;
  assert.equal(
    testCategory(
      ten(i => 0.005 + i * 0.001),
      strong,
      LAST
    ).pass,
    false
  );
});

test('too few funds cannot be tested', () => {
  assert.equal(testCategory(ten(() => 0.01).slice(0, 7), flat, LAST).pass, null);
});
