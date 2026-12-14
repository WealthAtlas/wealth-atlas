import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// No other test loads the server: importing it would open the socket and stdio.
test('server.js parses', () => {
  execFileSync(process.execPath, ['--check', fileURLToPath(new URL('server.js', import.meta.url))], {
    stdio: 'pipe',
  });
});
