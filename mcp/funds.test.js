import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summariseFund } from './funds.js';

const meta = { scheme_code: 1, scheme_name: 'Test Fund', isin_growth: 'INF1' };
const point = (iso, nav) => {
  const [y, m, d] = iso.split('-');
  return { date: `${d}-${m}-${y}`, nav: String(nav) };
};

test('absolute return up to a year, CAGR beyond, null without enough history', () => {
  // Newest first, as mfapi sends it.
  const data = [
    point('2026-12-08', 133.1),
    point('2025-12-08', 121),
    point('2024-12-08', 110),
    point('2023-12-08', 100),
  ];
  const { returnsPercent, navDate, nav } = summariseFund({ meta, data });
  assert.equal(nav, 133.1);
  assert.equal(navDate, '2026-12-08');
  assert.equal(returnsPercent['1y'], 10);
  assert.equal(returnsPercent['3y'], 10);
  assert.equal(returnsPercent['5y'], null);
  assert.equal(returnsPercent.sinceInception, 10);
});

test('max drawdown is the worst fall from a running peak', () => {
  const data = [
    point('2026-12-01', 90),
    point('2026-09-01', 60),
    point('2026-06-01', 120),
    point('2026-03-01', 100),
  ];
  assert.equal(summariseFund({ meta, data }).maxDrawdown5yPercent, -50);
});
