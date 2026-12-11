// End to end over a real socket: the real HTTP + WebSocket server, three players, a whole round.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createApp } from '../index.js';

const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'imposter-dist-'));
fs.mkdirSync(path.join(dist, 'assets'));
fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>IMPOSTER</title>');
fs.writeFileSync(path.join(dist, 'assets', 'a.js'), 'x');

class Client {
  constructor(port, uid, token = 't'.repeat(20), origin) {
    this.uid = uid;
    this.token = token;
    this.state = null;
    this.log = [];
    this.waiters = [];
    this.pending = new Map();
    this.id = 1;
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, origin ? { origin } : undefined);
    this.dead = new Promise((res) => {
      this.ws.on('unexpected-response', () => res('rejected'));
      this.ws.on('error', () => res('error'));
      this.ws.on('close', () => res('closed'));
    });
    this.ws.on('open', () => this.ws.send(JSON.stringify({ type: 'hello', uid: this.uid, token: this.token })));
    this.ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      this.log.push(msg);
      if (msg.type === 'state') this.state = msg;
      if (msg.type === 'res') this.pending.get(msg.id)?.(msg);
      this.waiters = this.waiters.filter((w) => !w(msg));
    });
  }
  open() {
    return this.until((m) => m.type === 'hello_ok' || m.type === 'hello_err');
  }
  until(pred, ms = 3000) {
    const hit = this.log.find(pred);
    if (hit) return Promise.resolve(hit);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout waiting for ' + pred.toString().slice(0, 90))), ms);
      this.waiters.push((m) => (pred(m) ? (clearTimeout(t), resolve(m), true) : false));
    });
  }
  call(name, data) {
    const id = this.id++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.ws.send(JSON.stringify({ type: 'call', id, name, data }));
    });
  }
  close() {
    this.ws.close();
  }
}

test('a whole round over real sockets, plus the HTTP side', async (t) => {
  const s = createApp({ dist, game: { graceMs: 100 } });
  const port = await s.listen(0, '127.0.0.1');
  t.after(() => s.close());

  // HTTP: health, SPA fallback, security headers
  const base = `http://127.0.0.1:${port}`;
  assert.equal(await (await fetch(`${base}/healthz`)).text(), 'ok');
  const page = await fetch(`${base}/some/deep/link`);
  assert.match(await page.text(), /IMPOSTER/);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal((await fetch(`${base}/assets/a.js`)).status, 200);
  assert.equal((await fetch(`${base}/assets/missing.js`)).status, 404);

  const [a, b, c] = ['aaaaaaaa-host', 'bbbbbbbb-guest', 'cccccccc-guest'].map((u) => new Client(port, u));
  for (const x of [a, b, c]) assert.equal((await x.open()).type, 'hello_ok');
  assert.equal((await a.until((m) => m.type === 'session')).code, null);

  const created = await a.call('createRoom', { name: 'Ayush' });
  assert.equal(created.ok, true);
  const code = created.result.code;
  assert.match(code, /^[A-HJ-NP-Z2-9]{4}$/);
  assert.equal((await b.call('joinRoom', { code, name: 'Mira' })).ok, true);
  assert.equal((await c.call('joinRoom', { code, name: 'Mira' })).code, 'name-taken');
  assert.equal((await c.call('joinRoom', { code, name: 'Juno' })).ok, true);

  assert.equal((await b.call('startGame', { code })).code, 'not-host');
  assert.equal((await a.call('startGame', { code })).ok, true);
  await Promise.all([a, b, c].map((x) => x.until((m) => m.type === 'state' && m.room.phase === 'role')));

  const roles = [a, b, c].map((x) => x.state.secret.role);
  assert.equal(roles.filter((r) => r === 'imposter').length, 1);
  const imposter = [a, b, c].find((x) => x.state.secret.role === 'imposter');
  const word = [a, b, c].find((x) => x.state.secret.role === 'crew').state.secret.word;
  assert.ok(!JSON.stringify(imposter.log).includes(word), 'the imposter never receives the word');
  for (const x of [a, b, c]) assert.ok(!JSON.stringify(x.log).includes('targetUid'));

  for (const x of [a, b, c]) await x.call('setReady', { code, ready: true });
  await a.until((m) => m.type === 'state' && m.room.phase === 'discussion');
  assert.equal((await a.call('advancePhase', { code, phase: 'discussion', round: 1, early: true })).ok, true);
  await a.until((m) => m.type === 'state' && m.room.phase === 'voting');

  const crew = [a, b, c].filter((x) => x !== imposter);
  assert.equal((await crew[0].call('submitVote', { code, targetUid: crew[0].uid, lock: true })).code, 'invalid-vote');
  for (const x of crew) assert.equal((await x.call('submitVote', { code, targetUid: imposter.uid, lock: true })).ok, true);
  assert.equal((await imposter.call('submitVote', { code, targetUid: crew[0].uid, lock: true })).ok, true);
  const end = await a.until((m) => m.type === 'state' && m.room.phase === 'results');
  assert.equal(end.room.winner, 'crew');
  assert.equal(end.room.imposterUid, imposter.uid);
  assert.equal(end.room.secretWord, word);

  // Refresh: a new socket for the same uid gets the room straight back.
  a.close();
  const a2 = new Client(port, a.uid);
  await a2.open();
  assert.equal((await a2.until((m) => m.type === 'session')).code, code);
  assert.equal(a2.state.room.phase, 'results');

  assert.equal((await a2.call('playAgain', { code })).ok, true);
  await a2.until((m) => m.type === 'state' && m.room.phase === 'lobby' && m.room.code === code);
  [a2, b, c].forEach((x) => x.close());
});

test('socket hardening: wrong token, bad input, voice off, foreign origin', async (t) => {
  const s = createApp({ dist, voice: null });
  const port = await s.listen(0, '127.0.0.1');
  t.after(() => s.close());

  const owner = new Client(port, 'dddddddd-owner');
  await owner.open();
  const thief = new Client(port, 'dddddddd-owner', 'z'.repeat(20));
  assert.equal((await thief.open()).type, 'hello_err');
  const badUid = new Client(port, 'x');
  assert.equal((await badUid.open()).type, 'hello_err');

  // garbage and unknown calls do not kill the connection
  owner.ws.send('not json');
  owner.ws.send(JSON.stringify({ type: 'call', id: 99, name: 'drop table', data: 5 }));
  assert.equal((await owner.until((m) => m.type === 'res' && m.id === 99)).code, 'unknown');
  const made = await owner.call('createRoom', { name: 'Solo' });
  assert.equal(made.ok, true);
  assert.equal((await owner.call('getVoiceToken', { code: made.result.code })).code, 'wrong-phase');

  const foreign = new Client(port, 'eeeeeeee-evil1', undefined, 'https://evil.example');
  assert.ok(['rejected', 'error', 'closed'].includes(await foreign.dead));
  assert.ok(!foreign.log.some((m) => m.type === 'hello_ok'), 'a foreign origin never gets in');

  // a socket that never says hello is dropped
  const quiet = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  await new Promise((r) => quiet.on('open', r));
  const closed = await new Promise((r) => quiet.on('close', r));
  assert.ok(closed);
  owner.close();
});
