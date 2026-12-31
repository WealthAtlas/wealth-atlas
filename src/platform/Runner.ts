/**
 * What the page can't do itself, done by the `wealth-runner` on this Mac: run a program, open a terminal, save to the disk. The runner does as it
 * is told, so what to run and what the answer means is decided here in the app.
 *
 * Its key lets whoever has it run anything as the user. It stays in this browser: never in sync, a backup, the bridge or a log,
 * and no value script runs in a page that has it (`ScriptExecutor`).
 */
const KEY_KEY = 'runner.key';
const PREPARED = 'runner.prepared';
const REFUSED = 'runner.refused';
/** What a script that ran in the page could have left there, to be run once a key is here. */
const LEFT_BEHIND = [
  'claude.settings',
  ...['asset', 'asset.review', 'goal', 'loan'].map(subject => `claudeChecks.${subject}`),
];
/** Always this Mac: whoever answers there gets the key. */
export const RUNNER_URL = 'http://127.0.0.1:8771';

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

export const hasRunnerKey = (): boolean => Boolean(localStorage.getItem(KEY_KEY));

/** The key that is here is not the right one. It still counts as a key: no script may run in the page. */
export const isKeyRefused = (): boolean => Boolean(localStorage.getItem(REFUSED));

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
  localStorage.removeItem(REFUSED);
}

async function send<T>(key: string, path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(RUNNER_URL + path, {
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

async function call<T>(path: string, body?: object): Promise<T> {
  const key = localStorage.getItem(KEY_KEY);
  if (!key) {
    throw new RunnerError('Add the access key of the runner in Settings → Runner first.', 401);
  }
  try {
    return await send<T>(key, path, body);
  } catch (error) {
    // A late answer to an earlier key says nothing about the one that is here now.
    const isCurrent = localStorage.getItem(KEY_KEY) === key;
    if (isCurrent && error instanceof RunnerError && error.status === 401)
      localStorage.setItem(REFUSED, 'yes');
    throw error;
  }
}

/** Tried before it is saved. */
export async function saveRunner(typed: string): Promise<void> {
  if (runnerMode() === 'off') throw new Error('Set up the runner first');
  const key = typed.trim();
  if (!key || /[^\x21-\x7e]/.test(key)) throw new Error('That is not the access key');
  await send(key, '/check');
  localStorage.setItem(KEY_KEY, key);
  localStorage.removeItem(REFUSED);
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
