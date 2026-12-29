import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoryOf, directGrowth, isClean, monthEnds, overlap, rankFunds } from './screen.js';

const START = 2018 * 12;
/** A fund whose NAV grows by `rate` a month, plus a wobble so that drawdowns differ. */
const fund = (schemeCode, rate, length = 80) => {
  const months = new Map();
  for (let i = 0; i < length; i++) {
    months.set(START + i, 100 * (1 + rate) ** i * (i % 6 === 5 ? 1 - schemeCode / 100 : 1));
  }
  return { schemeCode, name: `Fund ${schemeCode}`, months };
};
const row = (schemeName, schemeCategory = 'Equity Schemes - Flexi Cap Fund', schemeCode = 1) => ({
  schemeCode,
  schemeName,
  schemeCategory,
  date: '24-12-2026',
});

test('the old and the new AMFI label are one category', () => {
  assert.equal(categoryOf('Equity Scheme - Flexi Cap Fund'), 'flexi cap');
  assert.equal(categoryOf('Equity Schemes - Flexi Cap Fund'), 'flexi cap');
  assert.equal(categoryOf('Flexi Cap'), 'flexi cap');
  assert.equal(
    categoryOf('Equity Scheme - ELSS'),
    categoryOf('Equity Schemes - ELSS- Tax Saver Fund')
  );
});

test('only direct growth plans are kept, whatever the fund is called', () => {
  const kept = directGrowth(
    [
      row('A Flexi Cap Fund - Direct Plan - Growth', undefined, 1),
      row('B Flexi Cap - Growth Option Direct', 'Equity Scheme - Flexi Cap Fund', 2),
      row('C Growth Fund - Direct Plan - Income Distribution CUM Capital Withdrawal Option'),
      row('D Growth Fund - Direct Plan - IDCW'),
      row('E Flexi Cap Fund - Direct Plan - Bonus Growth'),
      row('F Flexi Cap Fund - Regular Plan - Growth'),
      row('G Flexi Cap Fund - Segregated Portfolio 1 - Direct Plan - Growth'),
      row('H Large Cap Fund - Direct Plan - Growth', 'Equity Scheme - Large Cap Fund'),
    ],
    'Flexi Cap Fund'
  );
  assert.deepEqual(
    kept.map(f => f.schemeCode),
    [1, 2]
  );
  assert.equal(kept[0].lastMonth, 2026 * 12 + 11);
});

test('an unknown category, or one whose funds are not alike, is refused', () => {
  const rows = [row('X Index Fund - Direct Plan - Growth', 'Index Funds - Equity Funds')];
  assert.throws(() => directGrowth(rows, 'Index Funds - Equity Funds'), /not alike/);
  assert.throws(() => directGrowth(rows, 'Nonsense'), /No category/);
});

test('month ends take the last NAV of each month', () => {
  const months = monthEnds([
    { date: '28-02-2026', nav: '12' },
    { date: '30-01-2026', nav: '11' },
    { date: '02-01-2026', nav: '10' },
  ]);
  assert.deepEqual(
    [...months],
    [
      [2026 * 12, 11],
      [2026 * 12 + 1, 12],
    ]
  );
});

test('a missing month or a change of unit is unclean', () => {
  assert.equal(isClean(fund(1, 0.01).months), true);
  const gap = fund(1, 0.01).months;
  gap.delete(START + 40);
  assert.equal(isClean(gap), false);
  const unit = fund(1, 0.01).months;
  for (let i = 40; i < 80; i++) unit.set(START + i, unit.get(START + i) * 100);
  assert.equal(isClean(unit), false);
});

test('the steadily better fund ranks first and the worst is in the bottom quarter', () => {
  const ranked = rankFunds(
    [fund(4, 0.004), fund(1, 0.015), fund(3, 0.008), fund(2, 0.011)],
    START + 79
  );
  assert.deepEqual(
    ranked.map(f => f.schemeCode),
    [1, 2, 3, 4]
  );
  assert.deepEqual(
    ranked.map(f => f.quartile),
    [1, 2, 3, 4]
  );
  // The top two both beat the median in every window, so they share that part of the score.
  assert.ok(ranked[0].score > 0.9 && ranked[0].score < 1);
});

test('under five years of history is not ranked', () => {
  const young = fund(9, 0.05, 60);
  assert.equal(rankFunds([fund(1, 0.01), young], START + 59).length, 0);
  assert.equal(rankFunds([fund(1, 0.01)], START + 60).length, 1);
});

test('nothing after the ranking date changes a past ranking', () => {
  const funds = [fund(1, 0.015), fund(2, 0.011), fund(3, 0.008)];
  const before = rankFunds(funds, START + 65);
  for (let i = 66; i < 80; i++) funds[2].months.set(START + i, 100_000);
  assert.deepEqual(rankFunds(funds, START + 65), before);
});

test('overlap flags funds that move together, and says when it cannot tell', () => {
  const moving = (schemeCode, sign, length = 40) => {
    const months = new Map();
    let nav = 100;
    for (let i = 40 - length; i < 40; i++) {
      months.set(START + i, nav);
      nav *= 1 + sign * 0.02 * Math.sin(i);
    }
    return { schemeCode, months };
  };
  const [twin, opposite, young] = overlap([
    moving(1, 1),
    moving(2, 1),
    moving(3, -1),
    moving(4, 1, 20),
  ]);
  assert.deepEqual(twin, { a: 1, b: 2, correlation: 1, nearlyIdentical: true });
  assert.equal(opposite.correlation, -1);
  assert.equal(opposite.nearlyIdentical, false);
  assert.deepEqual(young, { a: 1, b: 4, correlation: null, nearlyIdentical: null });
});
