import { timingSafeEqual } from 'node:crypto';
import { WebSocketServer } from 'ws';

const TIMEOUT_MS = 30_000;
/** Close codes the app understands. */
const REPLACED = 4000;
const REFUSED = 4001;

function sameToken(given, expected) {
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
        if (!sameToken(message?.hello, token)) return socket.close(REFUSED);
        app?.close(REPLACED);
        app = socket;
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
    call(method, params) {
      if (unavailable) return Promise.reject(new Error(unavailable));
      const socket = app;
      if (!socket) {
        return Promise.reject(
          new Error(
            'Wealth Atlas is not connected. Open the app and switch on Settings → Claude with the pairing code.'
          )
        );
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
