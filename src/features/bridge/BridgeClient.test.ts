// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
});

const TOKEN = 'a-very-secret-pairing-code';
const RealWebSocket = globalThis.WebSocket;

class FakeSocket {
  static OPEN = 1;
  static last: FakeSocket;
  readyState = 1;
  sent: string[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: (event: { code: number }) => void;
  constructor() {
    FakeSocket.last = this;
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
  }
  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

const settle = () => new Promise(resolve => setTimeout(resolve, 20));

async function client(handler: (method: string, params: unknown) => Promise<unknown>) {
  vi.resetModules();
  const { BridgeClient } = await import('./BridgeClient');
  BridgeClient.start(handler);
  BridgeClient.configure({ enabled: true, token: TOKEN });
  return BridgeClient;
}

/** The real MCP-side relay, so the two halves of the handshake are held to each other. */
async function relay(token: string) {
  // @ts-expect-error plain JavaScript outside the app
  const { createRelay } = await import('../../../mcp/bridge/relay.js');
  // Any free port: the app's real one is taken whenever a Claude session is open.
  const server = await createRelay({ port: 0, token, origins: [window.location.origin] });
  vi.stubGlobal(
    'WebSocket',
    class extends RealWebSocket {
      constructor() {
        super(`ws://127.0.0.1:${server.port}`);
      }
    }
  );
  return server;
}

beforeEach(() => stored.clear());
afterEach(() => vi.stubGlobal('WebSocket', RealWebSocket));

describe('against a server that cannot prove it knows the pairing code', () => {
  it('never sends the code and answers nothing', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    const handler = vi.fn(async () => 'everything');
    const bridge = await client(handler);
    const socket = FakeSocket.last;

    socket.onopen?.();
    socket.receive({ id: 1, method: 'backup' });
    socket.receive({ nonce: 'n', proof: 'guess' });
    socket.receive({ ready: true });
    socket.receive({ id: 2, method: 'backup' });
    await settle();

    expect(handler).not.toHaveBeenCalled();
    expect(socket.sent.join()).not.toContain(TOKEN);
    expect(bridge.getStatus()).toBe('refused');
  });
});

describe('against the real relay', () => {
  it('pairs, answers, and drops queued requests once switched off', async () => {
    const server = await relay(TOKEN);
    let release!: () => void;
    const held = new Promise<void>(resolve => (release = resolve));
    const handler = vi.fn(async (method: string) => {
      if (method === 'slow') await held;
      return method;
    });
    const bridge = await client(handler);
    await vi.waitFor(() => expect(bridge.getStatus()).toBe('connected'));
    await expect(server.call('overview')).resolves.toBe('overview');

    const slow = server.call('slow').catch(() => 'dropped');
    const queued = server.call('apply').catch(() => 'dropped');
    await vi.waitFor(() => expect(handler).toHaveBeenCalledWith('slow', undefined));
    bridge.configure({ enabled: false, token: TOKEN });
    release();
    await Promise.all([slow, queued]);
    await settle();

    expect(handler).not.toHaveBeenCalledWith('apply', undefined);
    await server.close();
  });

  it('reports a wrong code as refused', async () => {
    const server = await relay('a-different-code');

    const bridge = await client(async () => undefined);

    await vi.waitFor(() => expect(bridge.getStatus()).toBe('refused'));
    await server.close();
  });
});
