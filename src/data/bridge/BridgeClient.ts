import { Logger } from '@/domain/utils/Logger';

/**
 * The app's end of the Claude bridge: a socket out to the MCP server on this
 * machine, which asks questions and this answers.
 *
 * The switch and pairing code are device-local on purpose: they say which
 * machine's Claude may read this browser, so they never travel in sync or backup.
 */

const URL = 'ws://127.0.0.1:47615';
const ENABLED = 'bridge.enabled';
const TOKEN = 'bridge.token';
const RETRY_MS = 5000;
/** Close codes sent by `mcp/relay.js`. Neither is worth retrying on its own. */
const REPLACED = 4000;
const REFUSED = 4001;

export type BridgeStatus = 'off' | 'connecting' | 'connected' | 'refused' | 'replaced';

export interface BridgeConfig {
  enabled: boolean;
  token: string;
}

type Handler = (method: string, params: unknown) => Promise<unknown>;

let handler: Handler | undefined;
let socket: WebSocket | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;
let status: BridgeStatus = 'off';
/** One request at a time, so two writes never interleave. */
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<(status: BridgeStatus) => void>();

function setStatus(next: BridgeStatus): void {
  status = next;
  listeners.forEach(listener => listener(next));
}

function disconnect(): void {
  clearTimeout(retry);
  const current = socket;
  socket = undefined;
  current?.close();
}

async function answer(from: WebSocket, request: { id: number; method: string; params: unknown }) {
  let reply: object;
  try {
    reply = { id: request.id, result: await handler!(request.method, request.params) };
  } catch (error) {
    Logger.warn(`Bridge request "${request.method}" failed:`, error);
    reply = { id: request.id, error: error instanceof Error ? error.message : String(error) };
  }
  if (from.readyState === WebSocket.OPEN) from.send(JSON.stringify(reply));
}

function connect(): void {
  disconnect();
  const { enabled, token } = BridgeClient.getConfig();
  if (!handler || !enabled || !token) return setStatus('off');
  setStatus('connecting');

  const next = new WebSocket(URL);
  socket = next;
  next.onopen = () => next.send(JSON.stringify({ hello: token }));
  next.onmessage = event => {
    if (socket !== next) return;
    try {
      const message = JSON.parse(String(event.data));
      if (message.ready) return setStatus('connected');
      queue = queue.then(() => answer(next, message));
    } catch (error) {
      Logger.warn('Ignoring an unreadable bridge message:', error);
    }
  };
  next.onclose = event => {
    if (socket !== next) return;
    socket = undefined;
    if (event.code === REFUSED) return setStatus('refused');
    if (event.code === REPLACED) return setStatus('replaced');
    setStatus('connecting');
    retry = setTimeout(connect, RETRY_MS);
  };
}

export const BridgeClient = {
  start(next: Handler): void {
    if (handler) return;
    handler = next;
    connect();
  },

  getConfig(): BridgeConfig {
    return {
      enabled: localStorage.getItem(ENABLED) === 'true',
      token: localStorage.getItem(TOKEN) ?? '',
    };
  },

  configure({ enabled, token }: BridgeConfig): void {
    localStorage.setItem(ENABLED, String(enabled));
    localStorage.setItem(TOKEN, token.trim());
    connect();
  },

  getStatus(): BridgeStatus {
    return status;
  },

  onStatus(listener: (status: BridgeStatus) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
