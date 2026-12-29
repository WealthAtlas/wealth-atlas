import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { directGrowth, isClean, monthEnds } from './screen.js';

const API = 'https://api.mfapi.in/mf';
const cacheRoot = join(dirname(fileURLToPath(import.meta.url)), '..', 'cache');
const AT_ONCE = 4;
// mfapi.in refuses for a while after a few hundred downloads in a row.
const RETRY_AFTER_MS = [2_000, 8_000];

/** One download a day per address; the files of earlier days go. */
async function getCached(name, url) {
  const today = new Date().toISOString().slice(0, 10);
  const dir = join(cacheRoot, today);
  const file = join(dir, `${name}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));

  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`mfapi.in answered ${response.status} for ${url}`);
  const body = await response.json();
  mkdirSync(dir, { recursive: true });
  for (const day of readdirSync(cacheRoot)) {
    if (day < today) rmSync(join(cacheRoot, day), { recursive: true, force: true });
  }
  // Renamed into place, so a stopped download never leaves half a file to be read later.
  const partial = `${file}.${process.pid}`;
  writeFileSync(partial, JSON.stringify(body));
  renameSync(partial, file);
  return body;
}

export async function loadHistory(schemeCode) {
  const fund = await getCached(`fund-${schemeCode}`, `${API}/${schemeCode}`);
  if (fund.status !== 'SUCCESS' || !fund.data?.length) {
    throw new Error(`mfapi.in has no NAV history for scheme ${schemeCode}`);
  }
  return monthEnds(fund.data);
}

async function loadPatiently(schemeCode) {
  for (const wait of RETRY_AFTER_MS) {
    try {
      return await loadHistory(schemeCode);
    } catch {
      await new Promise(resolve => setTimeout(resolve, wait));
    }
  }
  return loadHistory(schemeCode);
}

/** The Direct Growth funds of a category with their month-end NAVs; `closed` adds those that ended. */
export async function loadCategory(category, { closed = false } = {}) {
  const latest = await getCached('latest', `${API}/latest`);
  const lastFull = lastFullMonth();
  const listed = directGrowth(latest, category).filter(f => closed || f.lastMonth >= lastFull);
  const queue = [...listed];
  const funds = [];
  let failed = 0;
  let unclean = 0;
  let reason = '';
  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { schemeCode, name } = next;
      const months = await loadPatiently(schemeCode).catch(error => {
        reason = error.message;
        return null;
      });
      if (!months) failed++;
      else if (!isClean(months)) unclean++;
      else funds.push({ schemeCode, name, months });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  if (failed > listed.length / 10) {
    throw new Error(
      `${failed} of ${listed.length} funds failed to download, so no ranking. Try again in a few minutes. Last error: ${reason}`
    );
  }
  return { funds, failed, unclean };
}

/** The month before this one: a ranking then stays the same for a whole month. */
export function lastFullMonth(now = new Date()) {
  return now.getUTCFullYear() * 12 + now.getUTCMonth() - 1;
}
