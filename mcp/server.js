import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { createRelay } from './relay.js';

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
  'decision',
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
asset: name, description, category, currency, valueModel (MARKET_BASED | FIXED_INCOME | MATURITY_BASED), interestRate (percent), maturityDate, maturityAmount, manualValue
transaction: assetId, type, quantity, totalAmount (positive; direction is type), date
sip: assetId, price, quantity, startDate, endDate, frequency
expense: amount, currency, date, category, isEssential, description
loan: name, description, principalAmount, currency, startDate
emi: loanId, name, amount, startDate, endDate, frequency
payment: loanId, amount, date, description
goal: name, targetAmount, maturityDate, inflationRate (fraction, 0.06), currency, allocations [{assetId, percentage}]
decision (create or delete only): category, action (buy|sell|hold), status (proposed|acted|declined), amount, currency, rationale
Values: type buy | sell. frequency DAILY | WEEKLY | BIWEEKLY | MONTHLY | QUARTERLY | SEMI_ANNUALLY | ANNUALLY. currency is an ISO code (INR).
Editing a schedule (sip or emi) removes the rows it generated; they are regenerated right after apply.`;

const server = new McpServer({ name: 'wealth-atlas', version: '1.0.0' });
const text = value => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
const readOnly = { readOnlyHint: true };

server.registerTool(
  'get_overview',
  {
    description:
      'Net worth, allocation and drift, upcoming instalments, overdue loans, goals, this month’s spending and currencies without a rate. Expenses are reported per currency and never converted.',
    annotations: readOnly,
  },
  async () => text(await relay.call('overview'))
);

server.registerTool(
  'list_records',
  {
    description:
      'Records of one kind, with computed figures for assets, loans and goals. parentId is the asset or loan id.',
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

let backedUp = false;

server.registerTool(
  'apply_changes',
  {
    description: `Writes a batch to the user's database, all or nothing. Pass the fingerprint from preview_changes to refuse if the records changed since.\n${FIELDS}`,
    inputSchema: z.object({ operations, fingerprint: z.string().optional() }),
    annotations: { readOnlyHint: false, destructiveHint: true },
  },
  async input => {
    if (!backedUp) {
      // The way back. If it cannot be saved, nothing is written.
      const backup = await relay.call('backup');
      mkdirSync(backupDir, { recursive: true, mode: 0o700 });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const file = join(backupDir, `wealth-atlas-backup-${stamp}.json`);
      writeFileSync(file, backup, { mode: 0o600 });
      console.error(`Saved a backup to ${file}`);
      backedUp = true;
    }
    return text(await relay.call('apply', input));
  }
);

await server.connect(new StdioServerTransport());
// Claude Code closing the pipe ends the session; the socket must not keep the process alive.
process.stdin.on('end', () => void relay.close().then(() => process.exit(0)));
