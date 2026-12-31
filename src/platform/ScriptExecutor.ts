interface CacheEntry {
  value: number;
  timestamp: number;
}

import { Logger } from '@/shared/Logger';
import { resultOf, runnerMode, runnerUrl, RunnerError, startProgram } from './Runner';
import { SettingsRepository } from './SettingsRepository';
import lockedSource from './valueScript.mjs?raw';

// In-memory cache for script execution results
const scriptExecutionCache = new Map<string, CacheEntry>();

// Default cache TTL (Time To Live) in milliseconds (5 minutes)
const DEFAULT_CACHE_TTL = 5 * 60 * 1000;

/**
 * When each script text last failed, kept across reloads: a broken script would
 * otherwise hit someone's API on every launch. Keyed by the text, so a rewritten
 * script is tried at once. Device-local, never synced.
 */
const FAILURES_KEY = 'scripts.failedAt.v1';
const RETRY_AFTER_FAILURE_MS = 60 * 60 * 1000;

function readFailures(): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(FAILURES_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function recordFailure(script: string, failedAt: number | undefined): void {
  const now = Date.now();
  const kept = Object.fromEntries(
    Object.entries(readFailures()).filter(([, at]) => now - at < RETRY_AFTER_FAILURE_MS)
  );
  if (failedAt === undefined) delete kept[script];
  else kept[script] = failedAt;
  try {
    localStorage.setItem(FAILURES_KEY, JSON.stringify(kept));
  } catch {
    // A full or blocked store costs the throttle, not the run.
  }
}

/**
 * After a secret or the runner's key changes, every script gets a fresh attempt: its text is the same, its result not.
 * shortcut: a secret that arrives by sync leaves this device's hour-long failure pause standing;
 * key the failures by secrets too if that ever bites.
 */
export function forgetScriptRuns(): void {
  scriptExecutionCache.clear();
  try {
    localStorage.removeItem(FAILURES_KEY);
  } catch {
    // Same as above: the throttle is best-effort.
  }
}

/** Whether this exact script failed within the last hour; callers skip it until then. */
export function recentlyFailed(script: string): boolean {
  const at = readFailures()[script];
  return typeof at === 'number' && at <= Date.now() && Date.now() - at < RETRY_AFTER_FAILURE_MS;
}

/**
 * The script as the body of a function of `sandbox` that gives its exports: ES6 exports become CommonJS,
 * and `with` puts what the sandbox holds (`fetch`, `secrets`, `exports`) in the script's reach.
 */
function functionBody(script: string): string {
  const commonJs = script
    // export function getValue() { ... } or export const getValue = ...
    .replace(
      /export\s+(function\s+getValue|const\s+getValue|let\s+getValue|var\s+getValue)/g,
      'sandbox.exports.getValue'
    )
    // export { getValue }
    .replace(/export\s*{\s*getValue\s*}/g, '// Exported getValue')
    // export default function() or export default async function()
    .replace(/export\s+default\s+(async\s+)?function/g, 'sandbox.exports.getValue = $1function')
    // export default getValue
    .replace(/export\s+default\s+getValue/g, 'sandbox.exports.getValue = getValue');
  return `
      with (sandbox) {
        ${commonJs}
        return sandbox.exports;
      }
    `;
}

/**
 * macOS's own sandbox around Node: the web, and of this Mac only the runner. Node's `--allow-net` alone also reaches unix sockets
 * and every local port, and there are programs behind those that do as they are told: a terminal, a broker's gateway.
 */
const sandboxProfile = (runnerPort: string) => `(version 1)
(allow default)
(deny network*)
(deny file-write*)
(deny process-fork)
(deny signal)
(allow network-outbound (literal "/private/var/run/mDNSResponder"))
(allow network-outbound (remote tcp "*:443") (remote tcp "*:80") (remote tcp "localhost:${runnerPort}"))`;

/** Node with no files, no other programs and no add-ons. The runner's key is a file too. */
const lockedNode = () => [
  ...['-p', sandboxProfile(new URL(runnerUrl()).port || '80')],
  ...['node', '--permission', '--allow-net', '--input-type=module', '-e', lockedSource],
];
const TIMEOUT_MS = 60_000;

/** On a browser with the runner's key: a script in the page could read the key and run anything. */
async function runLocked(script: string, secrets: Record<string, string>): Promise<unknown> {
  const { stdout, stderr, stopped } = await resultOf(
    await startProgram({
      program: '/usr/bin/sandbox-exec',
      args: lockedNode(),
      input: JSON.stringify({ body: functionBody(script), secrets, origin: location.origin }),
      timeoutMs: TIMEOUT_MS,
    })
  );
  if (stopped) throw new Error(`The script did not finish in ${TIMEOUT_MS / 1000} seconds`);
  let said: { value?: unknown; error?: string };
  try {
    said = JSON.parse(stdout);
  } catch {
    throw new Error(`The script stopped without an answer. ${stderr.trim().slice(-300)}`);
  }
  if (said.error !== undefined) throw new Error(said.error);
  return said.value;
}

const SCRIPTS_PAUSED = 'Value scripts wait until the runner is set up in Settings → Claude.';

/** With no key there is nothing to steal but the app's own data. Not a security sandbox. */
async function runInPage(script: string, secrets: Record<string, string>): Promise<unknown> {
  const sandbox = {
    console: {
      log: (...args: unknown[]) => Logger.info('Script log:', ...args),
      error: (...args: unknown[]) => Logger.error('Script error:', ...args),
      warn: (...args: unknown[]) => Logger.warn('Script warn:', ...args),
    },
    fetch: window.fetch.bind(window),
    setTimeout: window.setTimeout.bind(window),
    clearTimeout: window.clearTimeout.bind(window),
    secrets,
    exports: {} as { getValue?: () => Promise<number> },
  };
  const exports = new Function('sandbox', functionBody(script))(sandbox);
  if (typeof exports.getValue !== 'function') {
    throw new Error('Script must export a getValue function');
  }
  return exports.getValue();
}

/**
 * Runs a value script for its number: through the runner where this browser has its key, else in the page. Never in the page
 * because the runner is away. The script reads saved API keys as `secrets.NAME`.
 */
export async function executeValueScript(script: string): Promise<number> {
  // Keyed by the text itself: `btoa` of it threw on a ₹ or a curly quote.
  const cached = scriptExecutionCache.get(script);
  if (cached && Date.now() - cached.timestamp < DEFAULT_CACHE_TTL) return cached.value;
  try {
    // A copy, so a script cannot change what the next one reads.
    const secrets = { ...(await new SettingsRepository().get()).secrets };
    // Asked again after the wait: the key may have come meanwhile.
    const mode = runnerMode();
    if (mode === 'waiting') throw new RunnerError(SCRIPTS_PAUSED);
    const start = performance.now();
    const value = await (mode === 'on' ? runLocked : runInPage)(script, secrets);
    if (typeof value !== 'number' || Number.isNaN(value)) {
      throw new Error('getValue function must return a valid number');
    }
    Logger.info(`A value script answered in ${Math.round(performance.now() - start)} ms`);
    scriptExecutionCache.set(script, { value, timestamp: Date.now() });
    if (recentlyFailed(script)) recordFailure(script, undefined);
    return value;
  } catch (error) {
    Logger.warn('A value script failed:', error);
    // The runner being away says nothing about the script: try it again at the next look.
    if (!(error instanceof RunnerError)) recordFailure(script, Date.now());
    throw error;
  }
}
