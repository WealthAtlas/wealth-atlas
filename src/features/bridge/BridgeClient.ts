import { Logger } from '@/shared/Logger';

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
const SCRIPTS = 'bridge.allowScripts';
const RETRY_MS = 5000;
/** Close codes sent by `mcp/bridge/relay.js`. Neither is worth retrying on its own. */
const REPLACED = 4000;
const REFUSED = 4001;

export type BridgeStatus = 'off' | 'connecting' | 'connected' | 'refused' | 'replaced';

export interface BridgeConfig {
  enabled: boolean;
  token: string;
  /** Claude may write asset value scripts, which then run here with the app's data in reach. */
  allowScripts?: boolean;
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

/** Proof of knowing the pairing code, without sending it. Matches `mcp/bridge/relay.js`. */
async function prove(token: string, ...parts: string[]): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(token),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(parts.join(':')));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
}

function randomNonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16)).join(
    '-'
  );
}

async function answer(from: WebSocket, request: { id: number; method: string; params: unknown }) {
  let reply: object;
  const start = performance.now();
  try {
    reply = { id: request.id, result: await handler!(request.method, request.params) };
    Logger.info(`Claude used "${request.method}": ${Math.round(performance.now() - start)} ms`);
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
  const nonce = randomNonce();
  /** Whether the other end has shown it knows the pairing code. Nothing is answered before. */
  let trusted = false;

  const pair = async (message: { nonce?: unknown; proof?: unknown }) => {
    if (typeof message.nonce !== 'string') return;
    const expected = await prove(token, 'server', nonce, message.nonce);
    if (socket !== next) return;
    if (message.proof !== expected) {
      socket = undefined;
      next.close();
      return setStatus('refused');
    }
    const proof = await prove(token, 'app', nonce, message.nonce);
    trusted = true;
    next.send(JSON.stringify({ proof }));
  };

  next.onopen = () => next.send(JSON.stringify({ nonce }));
  next.onmessage = event => {
    if (socket !== next) return;
    try {
      const message = JSON.parse(String(event.data));
      if (!trusted) {
        void pair(message).catch(error => Logger.warn('Could not pair with Claude:', error));
        return;
      }
      if (message.ready) return setStatus('connected');
      // Checked again when its turn comes: switching off drops what is still waiting.
      queue = queue.then(() => (socket === next ? answer(next, message) : undefined));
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
      allowScripts: localStorage.getItem(SCRIPTS) === 'true',
    };
  },

  configure({ enabled, token, allowScripts }: BridgeConfig): void {
    localStorage.setItem(ENABLED, String(enabled));
    localStorage.setItem(TOKEN, token.trim());
    localStorage.setItem(SCRIPTS, String(Boolean(allowScripts)));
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
