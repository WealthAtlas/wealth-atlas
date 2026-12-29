// Would ranking funds on past returns have picked better ones? Run: pnpm backtest [category...]
// It failed in 7 of 9 categories on 2026-12-29, so the review does not use it.
import { fileURLToPath } from 'node:url';
import { lastFullMonth, loadCategory, loadHistory } from './market.js';
import { median, rankFunds } from './screen.js';

const NIFTY_50_FUND = 120716;
const FIRST_YEAR = 2018;
const PICKS = 3;
const MIN_FUNDS = 8;
const MIN_DATES = 3;
const PASS_SHARE = 0.6;
const CATEGORIES = [
  'Large Cap',
  'Large & Mid Cap',
  'Mid Cap',
  'Small Cap',
  'Flexi Cap',
  'Multi Cap',
  'Focused',
  'Value',
  'ELSS',
];

/** Growth of 1 from `from`. After its last NAV a closed fund earns its peers' median month. */
export function forwardGrowth({ months }, peers, from, length) {
  let growth = 1;
  for (let month = from + 1; month <= from + length; month++) {
    const own = change(months, month);
    growth *= own ?? median(peers.map(p => change(p.months, month)).filter(c => c !== null));
  }
  return growth;
}

const change = (months, month) =>
  months.has(month) && months.has(month - 1) ? months.get(month) / months.get(month - 1) : null;

/** One ranking date: yearly growth of the top picks, the category median and the index fund. */
function testDate(funds, benchmark, from, years) {
  const ranked = rankFunds(funds, from);
  if (ranked.length < MIN_FUNDS) return null;
  const byCode = new Map(funds.map(fund => [fund.schemeCode, fund]));
  const peers = ranked.map(({ schemeCode }) => byCode.get(schemeCode));
  const length = years * 12;
  const growths = peers.map(fund => forwardGrowth(fund, peers, from, length));
  const yearly = growth => growth ** (1 / years) - 1;
  const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    year: Math.floor(from / 12),
    years,
    funds: ranked.length,
    top: yearly(mean(growths.slice(0, PICKS))),
    median: yearly(median(growths)),
    bottomQuarter: yearly(mean(growths.filter((_, i) => ranked[i].quartile === 4))),
    index: yearly(benchmark.get(from + length) / benchmark.get(from)),
  };
}

export function summarise(dates) {
  const average = key => dates.reduce((sum, date) => sum + date[key], 0) / dates.length;
  return {
    dates: dates.length,
    top: average('top'),
    median: average('median'),
    bottomQuarter: average('bottomQuarter'),
    index: average('index'),
    beatBoth: dates.filter(d => d.top > d.median && d.top > d.index).length / dates.length,
  };
}

/** `last` is the last month with data. `pass` is null when there is too little to judge by. */
export function testCategory(funds, benchmark, last, step = 12) {
  const dates = [];
  for (const years of [1, 3]) {
    for (let from = FIRST_YEAR * 12 + 11; from + years * 12 <= last; from += step) {
      const date = testDate(funds, benchmark, from, years);
      if (date) dates.push(date);
    }
  }
  const threeYears = dates.filter(date => date.years === 3);
  if (threeYears.length < MIN_DATES) return { dates, pass: null };
  const { top, median: middle, index, beatBoth } = summarise(threeYears);
  return { dates, pass: top > middle && top > index && beatBoth >= PASS_SHARE };
}

const show = fraction => `${(fraction * 100).toFixed(1)}%`;
const line = (label, { dates, top, median: middle, bottomQuarter, index, beatBoth }) =>
  `  ${label.padEnd(24)} top ${PICKS} ${show(top)} | median ${show(middle)} | bottom quarter ${show(bottomQuarter)} | Nifty 50 ${show(index)} | beat both ${show(beatBoth)} of ${dates}`;

async function main(categories) {
  const last = lastFullMonth();
  const benchmark = await loadHistory(NIFTY_50_FUND);
  for (const category of categories) {
    const { funds, failed, unclean } = await loadCategory(category, { closed: true });
    const closed = funds.filter(fund => !fund.months.has(last)).length;
    const { dates, pass } = testCategory(funds, benchmark, last);
    const verdict = pass === null ? 'TOO LITTLE DATA' : pass ? 'PASS' : 'FAIL';
    console.log(
      `\n${category}: ${verdict} (${funds.length} funds, ${closed} closed; left out ${unclean} with bad data, ${failed} failed)`
    );
    const monthly = testCategory(funds, benchmark, last, 1).dates;
    for (const years of [3, 1]) {
      const of = list => list.filter(date => date.years === years);
      if (of(dates).length === 0) continue;
      console.log(line(`${years}y, year ends`, summarise(of(dates))));
      console.log(line(`${years}y, all months (info)`, summarise(of(monthly))));
    }
  }
  console.log(
    '\nYearly returns before tax and exit load. Few dates, and their 3-year windows overlap, so a pass is weak evidence.\nCategories are the latest recorded ones, and SEBI has redefined some since 2018.'
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main(process.argv.length > 2 ? process.argv.slice(2) : CATEGORIES);
}
