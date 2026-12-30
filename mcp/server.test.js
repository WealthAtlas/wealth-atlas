import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { registerBridgeTools } from './bridge/tools.js';
import { registerFundTools } from './funds/tools.js';
import { registerMarketTools } from './market/tools.js';
import { registerReviewTools } from './review/tools.js';

// No other test loads the server: importing it would open the socket and stdio.
test('server.js parses', () => {
  execFileSync(
    process.execPath,
    ['--check', fileURLToPath(new URL('server.js', import.meta.url))],
    {
      stdio: 'pipe',
    }
  );
});

test('only apply_changes may write, and no two modules share a tool name', () => {
  const tools = [];
  const server = { registerTool: (name, { annotations }) => tools.push({ name, annotations }) };
  registerBridgeTools(server, { relay: {}, saveBackup: () => {} });
  registerFundTools(server);
  registerMarketTools(server);
  registerReviewTools(server);
  assert.equal(new Set(tools.map(tool => tool.name)).size, tools.length);
  assert.deepEqual(
    tools.filter(tool => !tool.annotations.readOnlyHint).map(tool => tool.name),
    ['apply_changes']
  );
});
