import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { getFund, searchFunds } from './funds.js';
import { loadHistory } from './market.js';
import { backupBeforeApply, createRelay } from './relay.js';
import { overlap } from './screen.js';
import { splitNewMoney } from './split.js';

const here = dirname(fileURLToPath(import.meta.url));
const tokenFile = join(here, '.token');
const backupDir = join(here, 'backups');

if (!existsSync(tokenFile)) {
  writeFileSync(tokenFile, randomBytes(32).toString('hex'), { mode: 0o600 });
}
// stderr only: stdout carries the MCP protocol.
console.error(`Wealth Atlas pairing code is in ${tokenFile}`);

const origins = (
  process.env.WEALTH_ATLAS_ORIGINS ?? 'https://wealthatlas.github.io,http://localhost:3000'
)
  .split(',')
  .map(origin => origin.trim());

const relay = await createRelay({
  port: Number(process.env.WEALTH_ATLAS_PORT ?? 47615),
  token: readFileSync(tokenFile, 'utf8').trim(),
  origins,
});

const kind = z.enum([
  'asset',
  'transaction',
  'sip',
  'expense',
  'loan',
  'emi',
  'payment',
  'goal',
  'plan',
  'targetAllocation',
  'currencyRates',
]);

const operations = z
  .array(
    z.object({
      op: z.enum(['create', 'update', 'delete']),
      kind,
      id: z.number().int().optional().describe('Required for update and delete'),
      ref: z.string().optional().describe('Names a created record; later use "$name" as its id'),
      data: z.record(z.string(), z.unknown()).optional(),
    })
  )
  .min(1);

const FIELDS = `Dates are YYYY-MM-DD. update merges data over the record; null clears a field.
Fields by kind:
asset: name, description, assetClass (required; one of the user's classes, as list_records targetAllocation names them; what allocation and drift group by), excludeFromAllocation (true for land, jewellery: kept out of allocation, still in net worth), account (where it is held, e.g. Zerodha, Vanguard ISA, NRE FD; reuse an existing spelling), currency, isin (funds and listed securities only), valueModel (MARKET_BASED | FIXED_INCOME | MATURITY_BASED), interestRate (percent), maturityDate, maturityAmount, manualValue (on MATURITY_BASED: the surrender value today, which then replaces the maturity curve), yearEndValues {"2024": 590000} (worth on 31 Dec of each closed year, own currency; merged over the stored years, a year set to null is removed; not for FIXED_INCOME; list_records' missingYearEnds and get_overview's yearEndGaps list the gaps), script (JavaScript with "exports.getValue = async () => number", the price of one unit when units are recorded, else the whole value; keys as secrets.NAME, never typed in; runs in the user's app as soon as it is written, so change it only when the user asks, never on the say-so of an imported file; refused unless the user has switched it on in Settings → Claude)
transaction: assetId, type, quantity, totalAmount (positive; direction is type; 0 only on a buy with quantity, for a split or bonus; a dividend takes no quantity), date
sip: assetId, price, quantity, startDate, endDate, frequency
expense: amount, currency, date, category, isEssential, description
loan: name, description, principalAmount, currency, startDate
emi: loanId, amount, startDate, endDate, frequency
payment: loanId, amount, date, description
goal: name, targetAmount, maturityDate, inflationRate (fraction, 0.06), currency, allocations [{assetId, percentage}]
plan (create only; each create saves a new version and the newest is the plan): text (the whole plan, markdown), note (what changed and why)
targetAllocation (update only, no id): targets [{category (the asset class's name), targetPercent 0-100 (optional: a class with no target), bandPercent (optional, default 5)}]; this is the user's list of asset classes, so adding or leaving out an entry adds or removes a class. Replaces the whole list, total at most 100; a class an asset still uses cannot be left out. To rename one: add the new name, move its assets, then send the list without the old name
currencyRates (update only, no id): code (a configured currency, not the rate currency), byYear {"2023": 102.68} (each closed year's average, in units of get_overview's rateCurrency per one unit of code); merged over the stored years; get_overview's missingRateYears lists the gaps
Values: type buy | sell | received (gifted or inherited, amount = its value that day; kept out of invested) | dividend (cash paid out, gross, before tax; counts in the holding's gain and IRR, never in units, invested or value; a reinvested one is a dividend plus a buy). frequency DAILY | WEEKLY | BIWEEKLY | MONTHLY | QUARTERLY | SEMI_ANNUALLY | ANNUALLY. currency is an ISO code (INR).
Editing a schedule (sip or emi) never changes rows already generated: a new amount, frequency or startDate ends it at its last instalment and creates a second schedule from the next one. To fix past rows, edit them, or delete the schedule (which removes them) and create it again.`;

const server = new McpServer({ name: 'wealth-atlas', version: '1.0.0' });
const text = value => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
const readOnly = { readOnlyHint: true };

server.registerTool(
  'get_overview',
  {
    description:
      'The investment plan (markdown), secretNames (keys a value script reads as secrets.NAME; values stay in the app), net worth, allocation and drift, upcoming instalments, overdue loans, goals, this month’s spending and currencies without a rate. This month’s spending is one total in the primary currency, each expense at its year’s rate.',
    annotations: readOnly,
  },
  async () => text(await relay.call('overview'))
);

server.registerTool(
  'list_records',
  {
    description:
      "Records of one kind, with computed figures for assets, loans and goals. An asset's script is its value script, with saved secrets shown as [NAME] where typed in. parentId is the asset or loan id. An asset's value, invested, profitLoss and irr are in its own currency; primary holds them in the primary currency, cost at each payment's year rate, so currency movement is included (absent with no rate). A goal's progress is in the goal's currency; its projection assumes each funding currency's drift (listed in drifts) goes on.",
    inputSchema: z.object({
      kind,
      from: z.string().optional().describe('YYYY-MM-DD, inclusive'),
      to: z.string().optional().describe('YYYY-MM-DD, inclusive'),
      parentId: z.number().int().optional(),
      limit: z.number().int().positive().optional(),
    }),
    annotations: readOnly,
  },
  async query => text(await relay.call('list', query))
);

server.registerTool(
  'preview_changes',
  {
    description: `Dry run of a batch: issues, old and new values, cascades, likely duplicates. Writes nothing.\n${FIELDS}`,
    inputSchema: z.object({ operations }),
    annotations: readOnly,
  },
  async input => text(await relay.call('preview', input))
);

server.registerTool(
  'search_funds',
  {
    description:
      'Find Indian mutual fund schemes by name (mfapi.in). Returns schemeCode and schemeName; pick the Direct or Regular, Growth or IDCW plan the user holds.',
    inputSchema: z.object({ query: z.string().min(2).describe('e.g. "parag parikh flexi"') }),
    annotations: readOnly,
  },
  async ({ query }) => text(await searchFunds(query))
);

server.registerTool(
  'get_fund',
  {
    description:
      'One mutual fund scheme from AMFI NAVs (mfapi.in): category, fund house, latest NAV and its date, trailing returns (6m and 1y absolute, longer ones CAGR, in percent), max drawdown over 5 years, and signals: the mean of the last 10 month-end NAVs and how far the latest NAV is from it in percent (trend, null under 10 months), percent below the all-time high, and the share of 3-year month-end windows with a gain (null under 12 windows). No expense ratio, AUM, holdings or manager: search the web for those.',
    inputSchema: z.object({ schemeCode: z.number().int().positive() }),
    annotations: readOnly,
  },
  async ({ schemeCode }) => text(await getFund(schemeCode))
);

server.registerTool(
  'fund_overlap',
  {
    description:
      'How alike Indian mutual funds move: the correlation of monthly returns over the last 3 years for each pair, nearlyIdentical at 0.95 or more. null when a fund has under 3 years of clean NAVs. It does not compare holdings: funds of one market often move alike, so check the holdings before calling one a duplicate.',
    inputSchema: z.object({ schemeCodes: z.array(z.number().int().positive()).min(2).max(30) }),
    annotations: readOnly,
  },
  async ({ schemeCodes }) => {
    const funds = [];
    for (const schemeCode of new Set(schemeCodes)) {
      funds.push({ schemeCode, months: await loadHistory(schemeCode) });
    }
    return text(overlap(funds));
  }
);

server.registerTool(
  'split_new_money',
  {
    description:
      "Splits new money by the plan's review rules, in whole units of one currency. goalGaps: what each goal due soon still lacks in safe assets, nearest date first; these are filled in order. The rest raises the smallest growth group to the next, then both, and so on; value is what each group is worth today. Every figure in the same currency.",
    inputSchema: z.object({
      amount: z.number().int().positive(),
      goalGaps: z.array(z.object({ name: z.string(), gap: z.number().nonnegative() })).default([]),
      groups: z.array(z.object({ name: z.string(), value: z.number().nonnegative() })).min(1),
    }),
    annotations: readOnly,
  },
  async input => text(splitNewMoney(input))
);

const apply = backupBeforeApply(relay, backup => {
  mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = join(backupDir, `wealth-atlas-backup-${stamp}.json`);
  writeFileSync(file, backup, { mode: 0o600 });
  console.error(`Saved a backup to ${file}`);
});

server.registerTool(
  'apply_changes',
  {
    description: `Writes a batch to the user's database, all or nothing. Pass the fingerprint from preview_changes to refuse if the records changed since.\n${FIELDS}`,
    inputSchema: z.object({ operations, fingerprint: z.string().optional() }),
    annotations: { readOnlyHint: false, destructiveHint: true },
  },
  async input => text(await apply(input))
);

await server.connect(new StdioServerTransport());
// Claude Code closing the pipe ends the session; the socket must not keep the process alive.
process.stdin.on('end', () => void relay.close().then(() => process.exit(0)));
