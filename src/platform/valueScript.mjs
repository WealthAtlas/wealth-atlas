// Runs one value script outside the page: {body, secrets, origin} on stdin, its answer on stdout. ScriptExecutor.ts has the
// runner start it in a Node that may use the network and nothing else.
import { readFileSync } from 'node:fs';

const { body, secrets, origin } = JSON.parse(readFileSync(0, 'utf8'));
for (const name of Object.keys(process.env)) delete process.env[name]; // the user's name and folders
const say = (...x) => console.error(...x); // stdout carries only the answer
const reply = x => process.stdout.write(JSON.stringify(x), () => process.exit(0));
// As a browser does: a site, and the runner's unit prices, may answer only a page they know.
const fetchAsPage = (input, init) => {
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined)
  );
  if (!headers.has('origin')) headers.set('origin', origin);
  return fetch(input, { ...init, headers });
};
try {
  const exports = new Function('sandbox', body)({
    console: { log: say, info: say, warn: say, error: say },
    fetch: fetchAsPage,
    secrets,
    exports: {},
  });
  if (typeof exports.getValue !== 'function')
    throw new Error('Script must export a getValue function');
  const value = await exports.getValue();
  if (typeof value !== 'number' || Number.isNaN(value))
    throw new Error('getValue function must return a valid number');
  reply({ value });
} catch (e) {
  reply({ error: [e?.message ?? String(e), e?.cause?.code].filter(Boolean).join(': ') });
}
