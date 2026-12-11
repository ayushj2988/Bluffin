// GameServer tests: privacy of what is pushed to each player, server-driven timers, presence and cleanup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameServer } from '../game.js';
import { TIMINGS } from '../engine.js';

function setup(opts = {}) {
  const clock = { t: 1_000_000 };
  const sent = []; // { uid, msg }
  const game = new GameServer({
    now: () => clock.t,
    send: (uid, msg) => sent.push({ uid, msg }),
    pick: () => ({ word: 'Zorbaglorp', hint: 'A made-up thing', category: 'Test' }),
    rng: seeded(7),
    graceMs: 50,
    lobbyAwayMs: 60_000,
    ...opts,
  });
  return { game, clock, sent };
}

function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

const ok = async (game, uid, name, data) => {
  const r = await game.call(uid, name, data);
  assert.equal(r.ok, true, `${name} failed: ${r.code}`);
  return r.result;
};

async function startedRoom(n = 4) {
  const ctx = setup();
  const { game } = ctx;
  const uids = Array.from({ length: n }, (_, i) => `user-${i}-xxxxxxxx`);
  uids.forEach((u) => game.connect(u));
  const { code } = await ok(game, uids[0], 'createRoom', { name: 'Host' });
  for (let i = 1; i < n; i++) await ok(game, uids[i], 'joinRoom', { code, name: `P${i}` });
  await ok(game, uids[0], 'startGame', { code });
  const room = () => game.rooms.get(code).state;
  const imposter = uids.find((u) => room().secrets[u].role === 'imposter');
  return { ...ctx, uids, code, room, imposter };
}

const msgsTo = (sent, uid) => sent.filter((s) => s.uid === uid).map((s) => JSON.stringify(s.msg));

test('the word never reaches the imposter, and the role never reaches the crew', async () => {
  const { sent, uids, imposter } = await startedRoom(5);
  for (const u of uids) {
    const all = msgsTo(sent, u).join('\n');
    if (u === imposter) {
      assert.ok(!all.includes('Zorbaglorp'), 'imposter must never see the word');
      assert.ok(all.includes('A made-up thing'), 'imposter gets the hint');
    } else {
      assert.ok(all.includes('Zorbaglorp'), 'crew gets the word');
      assert.ok(!all.includes('"role":"imposter"'), 'crew never sees the imposter role');
      assert.ok(!all.includes('imposterUid'), 'crew never see who the imposter is');
    }
  }
});

test('nothing secret is on the public room before results', async () => {
  const { sent } = await startedRoom(4);
  for (const { msg } of sent.filter((s) => s.msg.type === 'state')) {
    for (const k of ['imposterUid', 'secretWord', 'tally', 'winner']) assert.ok(!(k in msg.room), `${k} leaked on the room doc`);
    for (const p of msg.players) assert.equal(typeof p.hasVoted, 'boolean');
  }
});

test('votes stay private: only your own vote comes back, never targetUid or anyone else\'s', async () => {
  const { game, sent, uids, code, room, clock } = await startedRoom(4);
  clock.t += TIMINGS.roleMs + 1;
  game.tick();
  assert.equal(room().room.phase, 'discussion');
  await ok(game, uids[0], 'advancePhase', { code, phase: 'discussion', round: 1, early: true });
  assert.equal(room().room.phase, 'voting');
  const before = sent.length;
  const target = uids.find((u) => u !== uids[1]);
  await ok(game, uids[1], 'submitVote', { code, targetUid: target, lock: false });
  const after = sent.slice(before);
  for (const { uid, msg } of after) {
    const text = JSON.stringify(msg);
    assert.ok(!text.includes('targetUid'));
    if (uid !== uids[1]) {
      assert.ok(!text.includes(target) || msg.players.some((p) => p.uid === target), 'only the voter is told who they picked');
      assert.equal(msg.secret?.vote, undefined, 'others never receive a vote');
    } else {
      assert.equal(msg.secret.vote, target);
    }
    assert.equal(msg.room.tally, undefined);
  }
  assert.equal(after.find((s) => s.uid === uids[2]).msg.players.find((p) => p.uid === uids[1]).hasVoted, true);
});

test('results reveal imposter, word and tally to everyone, only at results', async () => {
  const { game, sent, uids, code, room, clock, imposter } = await startedRoom(4);
  clock.t += TIMINGS.roleMs + 1;
  game.tick();
  await ok(game, uids[0], 'advancePhase', { code, phase: 'discussion', round: 1, early: true });
  for (const u of uids) await ok(game, u, 'submitVote', { code, targetUid: u === imposter ? uids.find((x) => x !== u) : imposter, lock: true });
  assert.equal(room().room.phase, 'results');
  const last = sent.filter((s) => s.uid === uids[1]).at(-1).msg;
  assert.equal(last.room.imposterUid, imposter);
  assert.equal(last.room.secretWord, 'Zorbaglorp');
  assert.equal(last.room.winner, 'crew');
  assert.ok(last.room.tally);
});

test('the server ends phases by itself when time runs out', async () => {
  const { game, clock, room } = await startedRoom(3);
  assert.equal(room().room.phase, 'role');
  clock.t += TIMINGS.roleMs + 1;
  game.tick();
  assert.equal(room().room.phase, 'discussion');
  clock.t += TIMINGS.discussionMs + 1;
  game.tick();
  assert.equal(room().room.phase, 'voting');
  clock.t += TIMINGS.votingMs + 1;
  game.tick();
  assert.equal(room().room.phase, 'results');
  assert.equal(room().room.winner, 'imposter', 'no votes means the imposter wins');
});

test('a dropped connection is only marked away after the grace period; a refresh in time changes nothing', async () => {
  const { game, uids, room } = await startedRoom(3);
  game.disconnect(uids[1]);
  game.connect(uids[1]); // refresh
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(room().players[uids[1]].connected, true);

  game.disconnect(uids[1]);
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(room().players[uids[1]].connected, false);
  game.connect(uids[1]); // comes back
  assert.equal(room().players[uids[1]].connected, true);
});

test('host leaving transfers host; lobby away players are removed; empty rooms vanish', async () => {
  const { game, clock } = setup();
  const uids = ['aaaaaaaa1', 'bbbbbbbb2', 'cccccccc3'];
  uids.forEach((u) => game.connect(u));
  const { code } = await ok(game, uids[0], 'createRoom', { name: 'A' });
  await ok(game, uids[1], 'joinRoom', { code, name: 'B' });
  await ok(game, uids[2], 'joinRoom', { code, name: 'C' });
  const room = () => game.rooms.get(code)?.state;

  await ok(game, uids[0], 'leaveRoom', { code });
  assert.equal(room().room.hostUid, uids[1]);

  game.disconnect(uids[2]);
  await new Promise((r) => setTimeout(r, 90));
  clock.t += 61_000;
  game.tick();
  assert.ok(!room().players[uids[2]] || room().players[uids[2]].left, 'away lobby player is removed');
  assert.equal(game.userRoom.has(uids[2]), false);

  await ok(game, uids[1], 'leaveRoom', { code });
  assert.equal(game.rooms.has(code), false);
});

test('errors are codes, not crashes', async () => {
  const { game } = setup();
  game.connect('lonely-user-1');
  assert.deepEqual(await game.call('lonely-user-1', 'joinRoom', { code: 'ZZZZ', name: 'x' }), { ok: false, code: 'not-found' });
  assert.deepEqual(await game.call('lonely-user-1', 'joinRoom', { code: 'AB', name: 'x' }), { ok: false, code: 'invalid-code' });
  assert.deepEqual(await game.call('lonely-user-1', 'startGame', { code: 'ABCD' }), { ok: false, code: 'not-in-room' });
  assert.deepEqual(await game.call('lonely-user-1', 'createRoom', { name: '' }), { ok: false, code: 'invalid-name' });
  assert.deepEqual(await game.call('lonely-user-1', 'nope', {}), { ok: false, code: 'unknown' });
  assert.deepEqual(await game.call('lonely-user-1', 'createRoom', null), { ok: false, code: 'invalid-name' });
});

test('voice: unavailable without LiveKit, token only for players in an active round', async () => {
  const { game, uids, code } = await startedRoom(3);
  assert.deepEqual(await game.call(uids[0], 'getVoiceToken', { code }), { ok: false, code: 'wrong-phase' });
  const ctx = await startedRoom(3);
  ctx.clock.t += TIMINGS.roleMs + 1;
  ctx.game.tick();
  assert.deepEqual(await ctx.game.call(ctx.uids[0], 'getVoiceToken', { code: ctx.code }), { ok: false, code: 'voice-unavailable' });
  ctx.game.voice = { createToken: async ({ uid, code: c }) => ({ token: 't', url: 'wss://x', room: c, uid }) };
  const r = await ctx.game.call(ctx.uids[0], 'getVoiceToken', { code: ctx.code });
  assert.equal(r.ok, true);
  assert.equal(r.result.room, ctx.code);
  assert.deepEqual(await ctx.game.call('stranger-uid-1', 'getVoiceToken', { code: ctx.code }), { ok: false, code: 'not-in-room' });
});

test('room cap', async () => {
  const { game } = setup({ maxRooms: 2 });
  for (const u of ['u-aaaaaaaa', 'u-bbbbbbbb']) await ok(game, u, 'createRoom', { name: 'x' });
  assert.deepEqual(await game.call('u-cccccccc', 'createRoom', { name: 'x' }), { ok: false, code: 'server-busy' });
});
