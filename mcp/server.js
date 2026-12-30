import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createRelay } from './bridge/relay.js';
import { registerBridgeTools } from './bridge/tools.js';
import { registerFundTools } from './funds/tools.js';
import { registerMarketTools } from './market/tools.js';
import { registerReviewTools } from './review/tools.js';

const here = dirname(fileURLToPath(import.meta.url));
const tokenFile = join(here, '.token');
const backupDir = join(here, 'backups');

if (!existsSync(tokenFile)) {
  writeFileSync(tokenFile, randomBytes(32).toString('hex'), { mode: 0o600 });
}
// stderr only: stdout carries the MCP protocol. Libraries log too.
console.log = console.error;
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

function saveBackup(backup) {
  mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = join(backupDir, `wealth-atlas-backup-${stamp}.json`);
  writeFileSync(file, backup, { mode: 0o600 });
  console.error(`Saved a backup to ${file}`);
}

const server = new McpServer({ name: 'wealth-atlas', version: '1.0.0' });
registerBridgeTools(server, { relay, saveBackup });
registerFundTools(server);
registerMarketTools(server);
registerReviewTools(server);

await server.connect(new StdioServerTransport());
// Claude Code closing the pipe ends the session; the socket must not keep the process alive.
process.stdin.on('end', () => void relay.close().then(() => process.exit(0)));
