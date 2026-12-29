// Ranking mutual funds within their category, from month-end NAVs. No downloads here (market.js).
// A month is a number, year * 12 + month from 0, so that months subtract.

const HISTORY = 60;
const WINDOW = 36;

const ALIASES = {
  'elss- tax saver': 'elss',
  'dynamic asset allocation or balanced advantage': 'balanced advantage',
  'balanced advantage fund/ dynamic asset allocation': 'balanced advantage',
};
// Funds here follow different things, so ranking them against each other says nothing about skill.
const NOT_ALIKE = /index fund|etf|exchange traded|fof|fund of funds|sector|thematic/i;

/** AMFI is renaming its categories, so a list holds both 'Equity Scheme - X Fund' and 'Equity Schemes - X Fund'. */
export function categoryOf(label) {
  const name = (label ?? '')
    .split(' - ')
    .at(-1)
    .trim()
    .toLowerCase()
    .replace(/ funds?$/, '');
  return ALIASES[name] ?? name;
}

/** The Direct Growth plans of one category, closed ones too, from mfapi's list of latest NAVs. */
export function directGrowth(latest, category) {
  const wanted = categoryOf(category);
  const rows = latest.filter(row => categoryOf(row.schemeCategory) === wanted);
  if (rows.length === 0) throw new Error(`No category "${category}" in the AMFI list`);
  if (rows.some(row => NOT_ALIKE.test(row.schemeCategory))) {
    throw new Error(`Funds in "${category}" are not alike (each follows its own index or sector)`);
  }
  return rows
    .filter(
      ({ schemeName }) =>
        /direct/i.test(schemeName) &&
        /growth/i.test(schemeName) &&
        !/idcw|income distribution|dividend|payout|bonus|segregated/i.test(schemeName)
    )
    .map(({ schemeCode, schemeName, date }) => ({
      schemeCode,
      name: schemeName,
      lastMonth: monthOf(date),
    }));
}

const monthOf = date => {
  const [, month, year] = date.split('-').map(Number);
  return year * 12 + month - 1;
};

/** Month to its last NAV, oldest first, from mfapi's newest-first `dd-mm-yyyy` history. */
export function monthEnds(data) {
  const months = new Map();
  for (const { date, nav } of data) {
    const month = monthOf(date);
    if (Number(nav) > 0 && !months.has(month)) months.set(month, Number(nav));
  }
  return new Map([...months].sort(([a], [b]) => a - b));
}

/** False with a month missing, or a jump that is a change of unit or a bad NAV rather than a return. */
export function isClean(months) {
  let previous;
  for (const [month, nav] of months) {
    if (previous) {
      const change = nav / previous.nav;
      if (month !== previous.month + 1 || change < 0.5 || change > 1.6) return false;
    }
    previous = { month, nav };
  }
  return true;
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return Number.isInteger(middle)
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[Math.floor(middle)];
}

/** Share of the others that each value beats, 0 to 1; equal values share the difference. */
function percentileRanks(values) {
  if (values.length === 1) return [1];
  return values.map(value => {
    const below = values.filter(other => other < value).length;
    const equal = values.filter(other => other === value).length - 1;
    return (below + equal / 2) / (values.length - 1);
  });
}

/**
 * Funds with five years of history up to `asOf`, best first. Reads no month after `asOf`, so the
 * same function ranks today and tests the ranking on past dates.
 */
export function rankFunds(funds, asOf) {
  const measured = funds
    .filter(({ months }) => months.has(asOf) && months.has(asOf - HISTORY))
    .map(({ schemeCode, name, months }) => {
      const windows = [];
      for (let end = asOf - (HISTORY - WINDOW); end <= asOf; end++) {
        windows.push((months.get(end) / months.get(end - WINDOW)) ** (12 / WINDOW) - 1);
      }
      let peak = 0;
      let maxDrawdown5y = 0;
      for (let month = asOf - HISTORY; month <= asOf; month++) {
        peak = Math.max(peak, months.get(month));
        maxDrawdown5y = Math.min(maxDrawdown5y, months.get(month) / peak - 1);
      }
      const momentum12m = months.get(asOf - 1) / months.get(asOf - 12) - 1;
      return { schemeCode, name, windows, maxDrawdown5y, momentum12m };
    });
  if (measured.length === 0) return [];

  const medians = measured[0].windows.map((_, i) => median(measured.map(f => f.windows[i])));
  const scored = measured.map(({ windows, ...fund }) => ({
    ...fund,
    return3yMedian: median(windows),
    beatsMedianShare: windows.filter((value, i) => value > medians[i]).length / windows.length,
  }));
  // Equal weights, fixed before the past-date test. Tuning them to it would make the test worthless.
  const parts = ['return3yMedian', 'beatsMedianShare', 'maxDrawdown5y', 'momentum12m'].map(key =>
    percentileRanks(scored.map(fund => fund[key]))
  );
  return scored
    .map((fund, i) => ({
      ...fund,
      score: parts.reduce((sum, ranks) => sum + ranks[i], 0) / parts.length,
    }))
    .sort((a, b) => b.score - a.score || a.schemeCode - b.schemeCode)
    .map((fund, i) => ({ ...fund, quartile: Math.floor((i * 4) / scored.length) + 1 }));
}

const OVERLAP = 0.95;

/** How alike each pair of funds moved over the last 3 years, from monthly returns. Not shared holdings. */
export function overlap(funds) {
  const pairs = [];
  funds.forEach((a, i) => {
    for (const b of funds.slice(i + 1)) {
      const correlation = correlate(a.months, b.months);
      pairs.push({
        a: a.schemeCode,
        b: b.schemeCode,
        correlation: correlation === null ? null : Math.round(correlation * 1000) / 1000,
        nearlyIdentical: correlation === null ? null : correlation >= OVERLAP,
      });
    }
  });
  return pairs;
}

/** Null without 36 clean monthly returns to the same last month, or when one never moves. */
function correlate(a, b) {
  const last = Math.min(Math.max(...a.keys()), Math.max(...b.keys()));
  const recent = months => new Map([...months].filter(([m]) => m >= last - WINDOW && m <= last));
  const [x, y] = [recent(a), recent(b)].map(months => {
    if (months.size !== WINDOW + 1 || !isClean(months)) return null;
    const navs = [...months.values()];
    const returns = navs.slice(1).map((nav, i) => nav / navs[i] - 1);
    const mean = returns.reduce((sum, value) => sum + value, 0) / WINDOW;
    return returns.map(value => value - mean);
  });
  if (!x || !y) return null;
  const dot = (p, q) => p.reduce((sum, value, i) => sum + value * q[i], 0);
  const spread = Math.sqrt(dot(x, x) * dot(y, y));
  return spread < 1e-12 ? null : dot(x, y) / spread;
}
