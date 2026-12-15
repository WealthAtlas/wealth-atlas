// Indian mutual fund data from mfapi.in: AMFI NAVs for every scheme, free, no key.
const API = 'https://api.mfapi.in/mf';
const YEAR = 365.25 * 86_400_000;

async function get(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`mfapi.in answered ${response.status} for ${url}`);
  return response.json();
}

export async function searchFunds(query) {
  const found = await get(`${API}/search?q=${encodeURIComponent(query)}`);
  return found.slice(0, 25);
}

export async function getFund(schemeCode) {
  const fund = await get(`${API}/${schemeCode}`);
  if (fund.status !== 'SUCCESS' || !fund.data?.length) {
    throw new Error(`mfapi.in has no NAV history for scheme ${schemeCode}`);
  }
  return summariseFund(fund);
}

const percent = fraction => Math.round(fraction * 10000) / 100;
const day = t => new Date(t).toISOString().slice(0, 10);

/** Trailing returns and drawdown from mfapi's newest-first `dd-mm-yyyy` NAV history. */
export function summariseFund({ meta, data }) {
  const navs = data
    .map(({ date, nav }) => {
      const [d, m, y] = date.split('-').map(Number);
      return { t: Date.UTC(y, m - 1, d), nav: Number(nav) };
    })
    .filter(point => point.nav > 0)
    .sort((a, b) => a.t - b.t);
  const latest = navs.at(-1);
  const monthsBack = months => {
    const date = new Date(latest.t);
    date.setUTCMonth(date.getUTCMonth() - months);
    return date.getTime();
  };

  // Up to a year: absolute return. Longer: CAGR, the way AMFI and fund factsheets quote it.
  const trailing = months => {
    const start = monthsBack(months);
    if (navs[0].t > start) return null;
    const growth = latest.nav / navs.findLast(point => point.t <= start).nav;
    return percent(months <= 12 ? growth - 1 : growth ** (12 / months) - 1);
  };

  let peak = 0;
  let drawdown = 0;
  const fiveYearsBack = monthsBack(60);
  for (const { t, nav } of navs) {
    if (t < fiveYearsBack) continue;
    peak = Math.max(peak, nav);
    drawdown = Math.min(drawdown, nav / peak - 1);
  }

  const inceptionYears = (latest.t - navs[0].t) / YEAR;
  return {
    schemeCode: meta.scheme_code,
    name: meta.scheme_name,
    fundHouse: meta.fund_house,
    category: meta.scheme_category,
    isin: meta.isin_growth ?? meta.isin_div_reinvestment,
    nav: latest.nav,
    navDate: day(latest.t),
    firstNavDate: day(navs[0].t),
    returnsPercent: {
      '6m': trailing(6),
      '1y': trailing(12),
      '3y': trailing(36),
      '5y': trailing(60),
      '10y': trailing(120),
      sinceInception:
        inceptionYears >= 1
          ? percent((latest.nav / navs[0].nav) ** (1 / inceptionYears) - 1)
          : null,
    },
    maxDrawdown5yPercent: percent(drawdown),
    signals: signals(navs),
  };
}

/** Trend, distance from peak and 3-year consistency, for timing a lump; navs oldest first. */
function signals(navs) {
  const latest = navs.at(-1).nav;
  // Last NAV of each calendar month; a month without a NAV is absent, never zero.
  const monthEnd = new Map();
  for (const { t, nav } of navs) {
    const date = new Date(t);
    monthEnd.set(date.getUTCFullYear() * 12 + date.getUTCMonth(), nav);
  }

  const lastTen = [...monthEnd.values()].slice(-10);
  const average10m = lastTen.reduce((sum, nav) => sum + nav, 0) / lastTen.length;
  const trend =
    lastTen.length < 10
      ? null
      : {
          average10m,
          percentFromAverage: percent(latest / average10m - 1),
          aboveTrend: latest > average10m,
        };

  let windows = 0;
  let gains = 0;
  for (const [month, nav] of monthEnd) {
    const start = monthEnd.get(month - 36);
    if (start === undefined) continue;
    windows++;
    if (nav > start) gains++;
  }

  const peak = Math.max(...navs.map(point => point.nav));
  return {
    trend,
    fromPeakPercent: percent(latest / peak - 1) || 0, // || 0: a new high reads 0, not -0
    rolling3yPositivePercent: windows < 12 ? null : percent(gains / windows),
  };
}
