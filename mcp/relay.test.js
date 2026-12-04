import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import WebSocket from 'ws';
import { backupBeforeApply, createRelay } from './relay.js';

const ORIGIN = 'http://localhost:3000';
const options = { port: 0, token: 'secret', origins: [ORIGIN] };

const prove = (token, ...parts) => createHmac('sha256', token).update(parts.join(':')).digest('hex');

/** Plays the app: connects, pairs, answers each request with `reply`. */
function app(port, { token = 'secret', origin = ORIGIN, reply } = {}) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}`, { origin });
  const ready = new Promise((resolve, reject) => {
    socket.on('open', () => socket.send(JSON.stringify({ nonce: 'app-nonce' })));
    socket.on('error', reject);
    socket.on('close', code => reject(new Error(`closed ${code}`)));
    socket.on('message', data => {
      const message = JSON.parse(data);
      if (message.proof) {
        const proof = prove(token, 'app', 'app-nonce', message.nonce);
        return socket.send(JSON.stringify({ proof }));
      }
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

test('backs up each newly connected app before its first write', async t => {
  const relay = await createRelay(options);
  t.after(() => relay.close());
  const saved = [];
  const apply = backupBeforeApply(relay, backup => saved.push(backup));
  const named = name => ({ reply: ({ method }) => ({ result: `${name} ${method}` }) });

  await app(relay.port, named('local')).ready;
  await apply({});
  await apply({});
  await app(relay.port, named('live')).ready;
  await apply({});

  assert.deepEqual(saved, ['local backup', 'live backup']);
});

test('writes nothing when the backup cannot be saved', async t => {
  const relay = await createRelay(options);
  t.after(() => relay.close());
  const called = [];
  await app(relay.port, { reply: ({ method }) => ({ result: called.push(method) }) }).ready;
  const apply = backupBeforeApply(relay, () => {
    throw new Error('disk full');
  });

  await assert.rejects(apply({}), /disk full/);
  assert.deepEqual(called, ['backup']);
});
