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

// One NAV on the 28th of each month from startMonth ('YYYY-MM'); navs oldest first, returned newest first.
const monthly = (startMonth, navs) => {
  const [y, m] = startMonth.split('-').map(Number);
  return navs
    .map((nav, i) => {
      const date = new Date(Date.UTC(y, m - 1 + i, 28)).toISOString().slice(0, 10);
      return point(date, nav);
    })
    .reverse();
};

test('trend averages the last NAV of each of the last 10 months', () => {
  // 12 months, 100..111; an earlier, higher NAV in the second-to-last month must be ignored.
  const data = monthly('2025-12', [100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111]);
  data.splice(1, 0, point('2026-10-05', 500)); // same month as 110, earlier date
  const { trend } = summariseFund({ meta, data }).signals;
  assert.equal(trend.average10m, 106.5);
  assert.equal(trend.percentFromAverage, 4.23);
  assert.equal(trend.aboveTrend, true);
});

test('trend counts the current month by its latest NAV, mid-month', () => {
  const data = [point('2027-01-10', 90), ...monthly('2026-03', Array(10).fill(100))];
  const { trend } = summariseFund({ meta, data }).signals;
  assert.equal(trend.average10m, 99); // nine 100s + 90
  assert.equal(trend.aboveTrend, false);
});

test('trend is null under 10 months', () => {
  const data = monthly('2026-03', [100, 101, 102, 103, 104, 105, 106, 107, 108]);
  assert.equal(summariseFund({ meta, data }).signals.trend, null);
});

test('from peak is the fall from the all-time high, 0 at a new high', () => {
  const fallen = summariseFund({ meta, data: monthly('2026-01', [100, 120, 90]) });
  assert.equal(fallen.signals.fromPeakPercent, -25);
  const atHigh = summariseFund({ meta, data: monthly('2026-01', [100, 90, 130]) });
  assert.ok(Object.is(atHigh.signals.fromPeakPercent, 0));
});

test('rolling 3-year: share of windows with a gain', () => {
  // Months 0..48: 100 for 0..35, 110 for 36..42 (7 gains), 90 for 43..48 (6 losses).
  const navs = [...Array(36).fill(100), ...Array(7).fill(110), ...Array(6).fill(90)];
  const { signals } = summariseFund({ meta, data: monthly('2022-01', navs) });
  assert.equal(signals.rolling3yPositivePercent, 53.85);
});

test('rolling 3-year is null under 12 windows, and skips a missing start month', () => {
  const eleven = monthly('2022-01', Array.from({ length: 47 }, (_, i) => 100 + i));
  assert.equal(summariseFund({ meta, data: eleven }).signals.rolling3yPositivePercent, null);
  const gap = monthly('2022-01', Array.from({ length: 49 }, (_, i) => 100 + i));
  gap.splice(36, 1); // drop month 12 (newest-first index 48 - 12): window ending month 48 loses its start
  const { signals } = summariseFund({ meta, data: gap });
  assert.equal(signals.rolling3yPositivePercent, 100); // 12 windows (36..47)
});
