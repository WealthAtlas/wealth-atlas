import assert from 'node:assert/strict';
import { test } from 'node:test';
import WebSocket from 'ws';
import { createRelay } from './relay.js';

const ORIGIN = 'http://localhost:3000';
const options = { port: 0, token: 'secret', origins: [ORIGIN] };

/** Plays the app: connects, says hello, answers each request with `reply`. */
function app(port, { token = 'secret', origin = ORIGIN, reply } = {}) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}`, { origin });
  const ready = new Promise((resolve, reject) => {
    socket.on('open', () => socket.send(JSON.stringify({ hello: token })));
    socket.on('error', reject);
    socket.on('close', code => reject(new Error(`closed ${code}`)));
    socket.on('message', data => {
      const message = JSON.parse(data);
      if (message.ready) return resolve();
      socket.send(JSON.stringify({ id: message.id, ...reply(message) }));
    });
  });
  return { socket, ready };
}

test('relays a call and its result, and the app error', async t => {
  const relay = await createRelay(options);
  t.after(() => relay.close());
  const client = app(relay.port, {
    reply: ({ method, params }) =>
      method === 'list' ? { result: params } : { error: 'no such thing' },
  });
  await client.ready;

  assert.deepEqual(await relay.call('list', { kind: 'asset' }), { kind: 'asset' });
  await assert.rejects(relay.call('other'), /no such thing/);
});

test('refuses a wrong origin and a wrong token', async t => {
  const relay = await createRelay(options);
  t.after(() => relay.close());

  await assert.rejects(app(relay.port, { origin: 'https://evil.example' }).ready);
  await assert.rejects(app(relay.port, { token: 'guess' }).ready, /closed 4001/);
  await assert.rejects(relay.call('overview'), /Wealth Atlas is not connected/);
});

test('a newer connection replaces the older', async t => {
  const relay = await createRelay(options);
  t.after(() => relay.close());
  const first = app(relay.port, { reply: () => ({ result: 'first' }) });
  await first.ready;
  const closed = new Promise(resolve => first.socket.on('close', resolve));
  await app(relay.port, { reply: () => ({ result: 'second' }) }).ready;

  assert.equal(await closed, 4000);
  assert.equal(await relay.call('overview'), 'second');
});

test('a taken port is reported by calls, not a crash', async t => {
  const first = await createRelay(options);
  t.after(() => first.close());
  const second = await createRelay({ ...options, port: first.port });
  t.after(() => second.close());

  await assert.rejects(second.call('overview'), new RegExp(String(first.port)));
});
