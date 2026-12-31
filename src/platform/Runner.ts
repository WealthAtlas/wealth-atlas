/**
 * What the page can't do itself, done by the `wealth-runner` on this Mac: run a program, open a terminal, save to the disk. The runner does as it
 * is told, so what to run and what the answer means is decided here in the app.
 *
 * Its key lets whoever has it run anything as the user. It stays in this browser: never in sync, a backup, the bridge or a log,
 * and no value script runs in a page that has it (`ScriptExecutor`).
 */
const URL_KEY = 'runner.url';
const KEY_KEY = 'runner.key';
const PREPARED = 'runner.prepared';
/** What a script that ran in the page could have left there, to be run once a key is here. */
const LEFT_BEHIND = [
  URL_KEY,
  'claude.settings',
  ...['asset', 'goal', 'loan'].map(subject => `claudeChecks.${subject}`),
];
export const USUAL_URL = 'http://127.0.0.1:8771';

/** The runner said no or can't be reached: not the fault of what it was asked to run. The text is for the user. */
export class RunnerError extends Error {
  /** `status`: what it answered; none when it was not reached. */
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message);
  }
}

export interface Program {
  /** A name or a whole path; an alias doesn't work. */
  program: string;
  /** Given as they are: there is no shell. */
  args: string[];
  input: string;
  timeoutMs: number;
  /** Only these; left out, the usual ones without any key. */
  env?: Record<string, string>;
}

export interface Ended {
  code: number | null;
  stdout: string;
  stderr: string;
  stopped: '' | 'time' | 'size';
}

type JobState =
  { state: 'running' } | { state: 'failed'; error: string } | ({ state: 'done' } & Ended);

export const runnerUrl = (): string => localStorage.getItem(URL_KEY) || USUAL_URL;
export const hasRunnerKey = (): boolean => Boolean(localStorage.getItem(KEY_KEY));

/** `waiting`: made ready for a key, so no value script runs in a page any more. */
export function runnerMode(): 'off' | 'waiting' | 'on' {
  if (hasRunnerKey()) return 'on';
  return localStorage.getItem(PREPARED) ? 'waiting' : 'off';
}

/**
 * Before a key may be typed: a value script that already ran in this page could still be there, listening. So scripts stop, and
 * every tab loads again. Only then does Settings take a key.
 */
export function prepareForKey(): void {
  LEFT_BEHIND.forEach(name => localStorage.removeItem(name));
  localStorage.setItem(PREPARED, 'yes');
  location.reload();
}

/** The other tabs, from their start: the one that prepares reloads itself. */
export function reloadWhenPrepared(): () => void {
  const listener = (event: StorageEvent) => {
    if (event.key === PREPARED && event.newValue) location.reload();
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

/** Takes the key out; value scripts run in the page again. */
export function forgetRunner(): void {
  localStorage.removeItem(KEY_KEY);
  localStorage.removeItem(PREPARED);
}

async function send<T>(url: string, key: string, path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${key}`,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new RunnerError(
      'The runner on this Mac is not reachable. Start it with wealth-runner/install.sh.'
    );
  }
  const answer = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new RunnerError(
      answer.error ?? `The runner answered ${response.status}`,
      response.status
    );
  }
  return answer;
}

function call<T>(path: string, body?: object): Promise<T> {
  const key = localStorage.getItem(KEY_KEY);
  if (!key) {
    return Promise.reject(
      new RunnerError('Add the access key of the runner in Settings → Claude first.', 401)
    );
  }
  return send(runnerUrl(), key, path, body);
}

/** Tried before it is saved. */
export async function saveRunner(typedUrl: string, typedKey: string): Promise<void> {
  if (runnerMode() === 'off') throw new Error('Set up the runner first');
  const key = typedKey.trim();
  if (!key || /[^\x21-\x7e]/.test(key)) throw new Error('That is not an access key');
  let url: URL;
  try {
    url = new URL(typedUrl.trim() || USUAL_URL);
  } catch {
    throw new Error(`The address must look like ${USUAL_URL}`);
  }
  // The key goes to this address, so a mistyped one must not take it off this Mac.
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname)) {
    throw new Error('The runner has to be on this Mac: 127.0.0.1 or localhost');
  }
  await send(url.origin, key, '/check');
  localStorage.setItem(URL_KEY, url.origin);
  localStorage.setItem(KEY_KEY, key);
}

/** Opens a command in a terminal, in a folder beside the runner's own. */
export async function openTerminal(title: string, folder: string, command: string): Promise<void> {
  await call('/open', { title, folder, command });
}

/** The number under which the runner keeps what the program says, for an hour. */
export async function startProgram(program: Program): Promise<string> {
  const { timeoutMs, ...rest } = program;
  return (await call<{ job: string }>('/run', { ...rest, timeout: timeoutMs })).job;
}

/** Keeps `value` on the Mac's disk under `name`, as a new file beside the earlier ones. */
export const store = (name: string, value: object): Promise<{ at: string }> =>
  call(`/store/${name}`, value);

/** The newest that was kept under `name`; undefined when there is none. */
export async function lastStored(
  name: string
): Promise<{ at: string; value: unknown } | undefined> {
  try {
    return await call(`/store/${name}`);
  } catch (error) {
    if (error instanceof RunnerError && error.status === 404) return undefined;
    throw error;
  }
}

/** Looks in a row at which the runner may be away: it is being started again, or the Mac just woke up. */
const PATIENCE = 10;

export async function resultOf(job: string): Promise<Ended> {
  let wait = 150;
  for (let missed = 0; ;) {
    try {
      const said = await call<JobState>(`/run/${job}`);
      if (said.state === 'done') return said;
      if (said.state === 'failed') throw new Error(said.error);
      missed = 0;
    } catch (error) {
      const away = error instanceof RunnerError && error.status === undefined;
      if (!away || ++missed >= PATIENCE) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, wait));
    wait = Math.min(wait * 1.5, 2000);
  }
}
