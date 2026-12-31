import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { WebSocketServer } from 'ws';

/** Long enough for an import of hundreds of rows. */
const TIMEOUT_MS = 120_000;
/** Close codes the app understands. */
const REPLACED = 4000;
const REFUSED = 4001;

/** Proof of knowing the pairing code, without sending it. Matches the app's BridgeClient. */
function prove(token, ...parts) {
  return createHmac('sha256', token).update(parts.join(':')).digest('hex');
}

function sameText(given, expected) {
  const a = Buffer.from(String(given));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * A loopback socket the open app connects to. It holds no domain knowledge: a
 * call goes to the app and its answer comes back.
 */
export async function createRelay({ port, token, origins }) {
  let app;
  let nextId = 1;
  let unavailable;
  const waiting = new Map();
  const challenges = new WeakMap();
  /** Counts paired apps, so a caller can tell one connection from the next. */
  let session = 0;

  const server = new WebSocketServer({
    host: '127.0.0.1',
    port,
    maxPayload: 64 * 1024 * 1024,
    verifyClient: ({ origin }) => origins.includes(origin),
  });

  await new Promise(resolve => {
    server.once('listening', resolve);
    server.once('error', error => {
      unavailable = `Could not listen on port ${port} (${error.code}). Is another Claude session using the bridge?`;
      resolve();
    });
  });

  const fail = (socket, reason) => {
    for (const [id, call] of waiting) {
      if (call.socket !== socket) continue;
      waiting.delete(id);
      call.reject(new Error(reason));
    }
  };

  server.on('connection', socket => {
    socket.on('error', () => {});
    socket.on('close', () => {
      if (app === socket) app = undefined;
      fail(socket, 'Wealth Atlas disconnected before answering');
    });
    socket.on('message', data => {
      let message;
      try {
        message = JSON.parse(data);
      } catch {
        return socket.close(REFUSED);
      }
      if (app !== socket) {
        const challenge = challenges.get(socket);
        if (!challenge) {
          if (typeof message?.nonce !== 'string') return socket.close(REFUSED);
          const nonce = randomBytes(16).toString('hex');
          challenges.set(socket, { app: message.nonce, server: nonce });
          const proof = prove(token, 'server', message.nonce, nonce);
          return socket.send(JSON.stringify({ nonce, proof }));
        }
        const expected = prove(token, 'app', challenge.app, challenge.server);
        if (!sameText(message?.proof, expected)) return socket.close(REFUSED);
        app?.close(REPLACED);
        app = socket;
        session++;
        return socket.send(JSON.stringify({ ready: true }));
      }
      const call = waiting.get(message.id);
      if (!call) return;
      waiting.delete(message.id);
      if (message.error) call.reject(new Error(message.error));
      else call.resolve(message.result);
    });
  });

  return {
    port: unavailable ? port : server.address().port,
    get session() {
      return session;
    },
    /** `expected` refuses the call if another app has connected since that session. */
    call(method, params, expected) {
      if (unavailable) return Promise.reject(new Error(unavailable));
      const socket = app;
      if (!socket) {
        return Promise.reject(
          new Error(
            'Wealth Atlas is not connected. Open the app and turn on Claude Code in Settings → Claude with the pairing code.'
          )
        );
      }
      if (expected !== undefined && expected !== session) {
        return Promise.reject(new Error('Wealth Atlas reconnected. Preview again.'));
      }
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(id);
          reject(new Error('Wealth Atlas did not answer in time. Check the data before retrying.'));
        }, TIMEOUT_MS);
        waiting.set(id, {
          socket,
          resolve: value => (clearTimeout(timer), resolve(value)),
          reject: error => (clearTimeout(timer), reject(error)),
        });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    close() {
      for (const socket of server.clients) socket.terminate();
      return new Promise(resolve => server.close(() => resolve()));
    },
  };
}

/** `apply`, saving a backup through `save` before the first write to each connected app. */
export function backupBeforeApply(relay, save) {
  let backedUp;
  return async params => {
    const session = relay.session;
    if (backedUp !== session) {
      // The way back. If it cannot be saved, nothing is written.
      save(await relay.call('backup', undefined, session));
      backedUp = session;
    }
    return relay.call('apply', params, session);
  };
}
