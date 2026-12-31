import 'fake-indexeddb/auto';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { AddressInfo, createServer as createSocketServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
});
vi.stubGlobal('location', { origin: 'https://app.example' });
import {
  hasRunnerKey,
  isKeyRefused,
  Program,
  RunnerError,
  resultOf,
  runnerMode,
  saveRunner,
  startProgram,
  store,
} from './Runner';
import { executeValueScript, forgetScriptRuns, recentlyFailed } from './ScriptExecutor';
import { SecretService } from './SecretService';

const at = vi.hoisted(() => ({ runner: 'http://127.0.0.1:8771' }));
vi.mock('./Runner', async original => ({
  ...(await original<object>()),
  get RUNNER_URL() {
    return at.runner;
  },
  startProgram: vi.fn(),
  resultOf: vi.fn(),
}));

const given = (text: string) => `exports.getValue = async () => (${text})`;

beforeEach(() => {
  vi.clearAllMocks();
  stored.clear();
  forgetScriptRuns();
  stored.set('runner.key', 'k3y');
  // As the runner does it: the same Node, really locked.
  let ended: ReturnType<typeof resultOf>;
  vi.mocked(startProgram).mockImplementation(async ({ program, args, input }: Program) => {
    ended = new Promise(resolve => {
      const child = execFile(program, args, (error, stdout, stderr) =>
        resolve({ code: error ? 1 : 0, stdout, stderr, stopped: '' })
      );
      child.stdin!.end(input);
    });
    return 'job';
  });
  vi.mocked(resultOf).mockImplementation(() => ended);
});

// macOS's sandbox is what locks it, so these can't run on a Linux CI.
const onMac = it.skipIf(process.platform !== 'darwin');

onMac('with a key a script runs outside the page, with its secrets', async () => {
  (globalThis as { inPage?: number }).inPage = 1;
  await new SecretService().set('PRICE', '7');
  await expect(executeValueScript(given('Number(secrets.PRICE)'))).resolves.toBe(7);
  await expect(executeValueScript('export default async function () { return 5; }')).resolves.toBe(
    5
  );
  await expect(executeValueScript(given('inPage'))).rejects.toThrow('inPage is not defined');
});

onMac('reads no files, starts no programs and sees no key', async () => {
  const file = `(await import('node:fs')).readFileSync('/etc/hosts', 'utf8').length`;
  const program = `(await import('node:child_process')).execSync('ls').length`;
  for (const text of [file, program]) {
    await expect(executeValueScript(given(text))).rejects.toThrow(/restricted|permission/i);
  }
  await expect(executeValueScript(given('localStorage.getItem("runner.key")'))).rejects.toThrow();
  expect(JSON.stringify(vi.mocked(startProgram).mock.calls)).not.toContain('k3y');
});

onMac('calls out under the address of the app, as from the page', async () => {
  const server = createServer((request, response) =>
    response.end(JSON.stringify({ ok: request.headers.origin === 'https://app.example' ? 3 : 0 }))
  );
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  at.runner = url; // of this Mac it reaches only the runner
  const script = given(`(await (await fetch('${url}')).json()).ok`);
  await expect(executeValueScript(script)).resolves.toBe(3);
  server.close();
});

onMac(
  'reaches no other program on this Mac, by a port or a unix socket, and signals none',
  async () => {
    const port = createSocketServer(socket => socket.end());
    const unix = createSocketServer(socket => socket.end());
    const path = join(tmpdir(), `wa-${process.pid}.sock`);
    await new Promise<void>(resolve => port.listen(0, '127.0.0.1', resolve));
    await new Promise<void>(resolve => unix.listen(path, resolve));
    const connect = (where: object) => `await new Promise((resolve, reject) => {
    import('node:net').then(({ connect }) =>
      connect(${JSON.stringify(where)}).on('connect', () => resolve(1)).on('error', reject)); })`;
    for (const where of [
      { host: '127.0.0.1', port: (port.address() as AddressInfo).port },
      { path },
    ]) {
      await expect(executeValueScript(given(connect(where)))).rejects.toThrow('EPERM');
    }
    // SIGCONT does nothing to a running process, should it get through.
    await expect(
      executeValueScript(given(`process.kill(${process.pid}, 'SIGCONT') ? 1 : 0`))
    ).rejects.toThrow('EPERM');
    port.close();
    unix.close();
  }
);

it('runs no script at all between setting up and the key', async () => {
  stored.clear();
  stored.set('runner.prepared', 'yes');
  await expect(executeValueScript(given('1'))).rejects.toThrow('Settings');
  expect(startProgram).not.toHaveBeenCalled();
});

it('never falls back to the page when the runner is away, nor blames the script', async () => {
  vi.mocked(startProgram).mockRejectedValue(new RunnerError('not reachable'));
  await expect(executeValueScript(given('1'))).rejects.toThrow('not reachable');
  expect(recentlyFailed(given('1'))).toBe(false);
});

it('saves a key only after the runner took it, and says when it is refused', async () => {
  stored.clear();
  await expect(saveRunner('k')).rejects.toThrow('Set up');
  stored.set('runner.prepared', 'yes');
  const fetching = vi.fn(async () => new Response('{"error":"wrong"}', { status: 401 }));
  vi.stubGlobal('fetch', fetching);
  await expect(saveRunner('bad')).rejects.toThrow('wrong');
  expect(fetching).toHaveBeenCalledTimes(1);
  expect(hasRunnerKey()).toBe(false);
  fetching.mockResolvedValue(new Response('{"ok":true}'));
  await saveRunner(' good ');
  expect(hasRunnerKey()).toBe(true);
  // One that is refused later still counts as a key: no script may run in the page.
  fetching.mockImplementation(async () => new Response('{"error":"wrong"}', { status: 401 }));
  await expect(store('x', {})).rejects.toThrow('wrong');
  expect([isKeyRefused(), runnerMode()]).toEqual([true, 'on']);
  fetching.mockResolvedValue(new Response('{"ok":true}'));
  await saveRunner('right');
  expect(isKeyRefused()).toBe(false);
  vi.unstubAllGlobals();
});
