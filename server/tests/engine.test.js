import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../engine.js';
import { CATEGORIES, DIFFICULTIES, pickWord } from '../wordbank.js';

// ---- in-memory stand-in for the Firestore the engine's ops are applied to ----
class Store {
  constructor(code) {
    this.code = code;
    this.room = null;
    this.players = {};
    this.secrets = {};
    this.votes = {};
    this.now = 1_000_000;
  }
  state() {
    return structuredClone({ code: this.code, room: this.room, players: this.players, secrets: this.secrets, votes: this.votes });
  }
  apply({ ops }) {
    for (const op of ops) {
      if (op.col === 'room') {
        if (op.kind === 'set') this.room = structuredClone(op.data);
        else for (const [k, v] of Object.entries(op.data)) v === E.DELETE ? delete this.room[k] : (this.room[k] = structuredClone(v));
        continue;
      }
      const col = this[op.col];
      if (op.kind === 'delete') delete col[op.id];
      else if (op.kind === 'set') col[op.id] = { uid: op.id, ...structuredClone(op.data) };
      else {
        assert.ok(col[op.id], `update of missing doc ${op.col}/${op.id}`);
        for (const [k, v] of Object.entries(op.data)) v === E.DELETE ? delete col[op.id][k] : (col[op.id][k] = structuredClone(v));
      }
    }
  }
  run(fn, input) {
    const res = fn(this.state(), { ...input, now: this.now });
    this.apply(res);
    return res.result;
  }
  tick(ms) {
    this.now += ms;
  }
}

const throwsCode = (fn, code) => assert.throws(fn, (e) => e instanceof E.EngineError && e.code === code, `expected ${code}`);

function lobby(n = 4) {
  const s = new Store('K7QX');
  const r = E.createRoomOps({ code: 'K7QX', uid: 'u0', name: 'Host', now: s.now });
  s.apply(r);
  for (let i = 1; i < n; i++) {
    s.tick(10);
    s.run(E.joinOps, { uid: `u${i}`, name: `P${i}` });
  }
  return s;
}
const start = (s, rng) => s.run(E.startOps, { uid: 'u0', pick: pickWord, rng });
const uids = (s) => Object.keys(s.players);

test('room codes use only unambiguous characters', () => {
  for (let i = 0; i < 2000; i++) {
    const c = E.makeCode();
    assert.match(c, /^[A-HJ-NP-Z2-9]{4}$/);
  }
  assert.equal(E.cleanCode('o0i1k7-qx9'), 'K7QX');
});

test('join: duplicate names, full room, rejoin with same uid, and already started', () => {
  const s = lobby(3);
  throwsCode(() => s.run(E.joinOps, { uid: 'x', name: ' p1 ' }), 'name-taken');
  throwsCode(() => s.run(E.joinOps, { uid: 'x', name: '   ' }), 'invalid-name');
  for (let i = 3; i < 8; i++) s.run(E.joinOps, { uid: `u${i}`, name: `P${i}` });
  assert.equal(uids(s).length, 8);
  throwsCode(() => s.run(E.joinOps, { uid: 'u9', name: 'Late' }), 'room-full');
  // rejoining as an existing uid never duplicates, and works even when the room is full
  s.run(E.joinOps, { uid: 'u3', name: 'ignored' });
  assert.equal(uids(s).length, 8);
  assert.equal(s.players.u3.name, 'P3');
  start(s);
  throwsCode(() => s.run(E.joinOps, { uid: 'newbie', name: 'New' }), 'already-started');
  s.run(E.joinOps, { uid: 'u2', name: 'x' }); // refresh mid-game restores the same player
  assert.equal(s.players.u2.connected, true);
});

test('settings are host-only and validated', () => {
  const s = lobby();
  const cfg = { categories: CATEGORIES, difficulties: DIFFICULTIES };
  throwsCode(() => s.run(E.settingsOps, { uid: 'u1', category: 'Movies', ...cfg }), 'not-host');
  s.run(E.settingsOps, { uid: 'u0', category: 'Animals', difficulty: 'Hard', ...cfg });
  assert.equal(s.room.category, 'Animals');
  assert.equal(s.room.difficulty, 'Hard');
  throwsCode(() => s.run(E.settingsOps, { uid: 'u0', category: 'Nope', ...cfg }), 'invalid-setting');
});

test('start: host only, needs 3 players, crew get the word, imposter gets only a hint', () => {
  const small = lobby(2);
  throwsCode(() => start(small), 'not-enough-players');

  const s = lobby(5);
  throwsCode(() => s.run(E.startOps, { uid: 'u1', pick: pickWord }), 'not-host');
  start(s);
  assert.equal(s.room.phase, 'role');
  assert.equal(s.room.round, 1);
  assert.equal(s.room.speakingOrder.length, 5);
  assert.equal(new Set(s.room.speakingOrder).size, 5);
  const imposters = Object.values(s.secrets).filter((x) => x.role === 'imposter');
  assert.equal(imposters.length, 1, 'exactly one imposter');
  assert.ok(imposters[0].hint && !('word' in imposters[0]), 'imposter sees a hint and never the word');
  const crew = Object.values(s.secrets).filter((x) => x.role === 'crew');
  assert.equal(crew.length, 4);
  assert.equal(new Set(crew.map((c) => c.word)).size, 1, 'whole crew shares one word');
  assert.ok(crew.every((c) => !('hint' in c)));
  // nothing secret leaks onto the public room document before results
  for (const k of ['imposterUid', 'winner', 'secretWord', 'tally']) assert.ok(!(k in s.room), `${k} must not be public yet`);
  assert.ok(!JSON.stringify(s.room).includes(crew[0].word));
});

test('role phase: everyone pressing Continue starts discussion; the timer is a safety net', () => {
  const s = lobby(3);
  start(s);
  for (const u of ['u0', 'u1']) s.run(E.readyOps, { uid: u, ready: true });
  assert.equal(s.room.phase, 'role');
  s.run(E.readyOps, { uid: 'u2', ready: true });
  assert.equal(s.room.phase, 'discussion');
  assert.equal(s.room.phaseEndsAt, s.now + E.TIMINGS.discussionMs);
  assert.ok(Object.values(s.players).every((p) => !p.ready));

  const t = lobby(3);
  start(t);
  const { phase, round } = t.room;
  assert.deepEqual(t.run(E.advanceOps, { uid: 'u1', phase, round }), { advanced: false, reason: 'too-early' });
  t.tick(E.TIMINGS.roleMs + 1);
  assert.deepEqual(t.run(E.advanceOps, { uid: 'u1', phase, round }), { advanced: true });
  assert.equal(t.room.phase, 'discussion');
});

test('advancePhase is idempotent when many clients call it at once', () => {
  const s = lobby(4);
  start(s);
  s.tick(E.TIMINGS.roleMs + 1);
  const call = (u) => s.run(E.advanceOps, { uid: u, phase: 'role', round: 1 });
  const results = ['u0', 'u1', 'u2', 'u3'].map(call);
  assert.equal(results.filter((r) => r.advanced).length, 1);
  assert.ok(results.slice(1).every((r) => r.reason === 'stale'));
  assert.equal(s.room.phase, 'discussion');
  // a stale round number is ignored too
  assert.equal(s.run(E.advanceOps, { uid: 'u0', phase: 'discussion', round: 99 }).advanced, false);
});

test('discussion: host can end early, others cannot; turn finishing only by the suggested speaker', () => {
  const s = lobby(4);
  start(s);
  s.tick(E.TIMINGS.roleMs + 1);
  s.run(E.advanceOps, { uid: 'u0', phase: 'role', round: 1 });
  throwsCode(() => s.run(E.advanceOps, { uid: 'u2', phase: 'discussion', round: 1, early: true }), 'not-host');

  const speaker = s.room.speakingOrder[0];
  const other = s.room.speakingOrder[1];
  assert.equal(s.run(E.turnOps, { uid: other, fromIndex: 0 }).advanced, false);
  assert.equal(s.run(E.turnOps, { uid: speaker, fromIndex: 0 }).advanced, true);
  assert.equal(s.room.turn.index, 1);
  assert.equal(s.run(E.turnOps, { uid: speaker, fromIndex: 0 }).advanced, false, 'already moved on');

  // the suggestion also advances on a fixed interval, derived from the clock
  s.tick(E.TIMINGS.turnMs * 2 + 5);
  assert.equal(E.currentTurn(s.room, new Set(uids(s)), s.now).index, 3);

  assert.equal(s.run(E.advanceOps, { uid: 'u0', phase: 'discussion', round: 1, early: true }).advanced, true);
  assert.equal(s.room.phase, 'voting');
});

function toVoting(n = 5) {
  const s = lobby(n);
  start(s);
  uids(s).forEach((u) => s.run(E.readyOps, { uid: u, ready: true }));
  s.run(E.advanceOps, { uid: 'u0', phase: 'discussion', round: 1, early: true });
  assert.equal(s.room.phase, 'voting');
  return s;
}
const imposterOf = (s) => Object.keys(s.secrets).find((u) => s.secrets[u].role === 'imposter');
const vote = (s, uid, targetUid, lock = false) => s.run(E.voteOps, { uid, targetUid, lock });

test('voting: change until locked, no self-vote, players only see a boolean, vote docs stay separate', () => {
  const s = toVoting(5);
  throwsCode(() => vote(s, 'u1', 'u1'), 'invalid-vote');
  throwsCode(() => vote(s, 'u1', 'ghost'), 'invalid-vote');
  vote(s, 'u1', 'u2');
  vote(s, 'u1', 'u3'); // changed mind
  assert.equal(s.votes.u1.targetUid, 'u3');
  assert.equal(s.players.u1.hasVoted, true);
  assert.deepEqual(Object.keys(s.players.u1).filter((k) => /vote|target/i.test(k)), ['hasVoted']);
  assert.ok(!('vote' in s.room) && !JSON.stringify(s.room).includes('targetUid'));
  vote(s, 'u1', undefined, true); // lock in the current choice
  assert.equal(s.votes.u1.locked, true);
  throwsCode(() => vote(s, 'u1', 'u4'), 'vote-locked');
  assert.equal(s.room.phase, 'voting', 'not everyone has locked yet');
});

test('results: crew wins only when the imposter has the most votes', () => {
  const s = toVoting(5);
  const imp = imposterOf(s);
  for (const u of uids(s)) vote(s, u, u === imp ? uids(s).find((x) => x !== imp) : imp, true);
  assert.equal(s.room.phase, 'results', 'ends early once everyone locks in');
  assert.equal(s.room.imposterUid, imp);
  assert.equal(s.room.winner, 'crew');
  assert.equal(s.room.secretWord, Object.values(s.secrets).find((x) => x.role === 'crew').word);
  assert.equal(s.room.tally[imp], 4);
  assert.equal(Object.keys(s.room.tally).length, 5, 'tally includes zero-vote players');
  assert.equal(s.room.phaseEndsAt, null);
});

test('results: wrong person eliminated, a tie for first, and no votes all mean the imposter wins', () => {
  // wrong person
  let s = toVoting(5);
  let imp = imposterOf(s);
  let scapegoat = uids(s).find((u) => u !== imp);
  for (const u of uids(s)) vote(s, u, u === scapegoat ? imp : scapegoat, true);
  assert.equal(s.room.winner, 'imposter');

  // tie for first: imposter 2, other 2, one stray
  s = toVoting(5);
  imp = imposterOf(s);
  const [a, b, c] = uids(s).filter((u) => u !== imp);
  const d = uids(s).filter((u) => u !== imp && u !== a && u !== b && u !== c)[0];
  vote(s, a, imp, true);
  vote(s, b, imp, true);
  vote(s, imp, c, true);
  vote(s, c, d === undefined ? a : a, true);
  vote(s, d, c, true);
  assert.equal(s.room.tally[imp], 2);
  assert.equal(s.room.tally[c], 2);
  assert.equal(s.room.phase, 'results');
  assert.equal(s.room.winner, 'imposter', 'tie for first goes to the imposter');

  // nobody voted: timer runs out
  s = toVoting(4);
  s.tick(E.TIMINGS.votingMs + 1);
  s.run(E.advanceOps, { uid: 'u1', phase: 'voting', round: 1 });
  assert.equal(s.room.phase, 'results');
  assert.equal(s.room.winner, 'imposter');
  assert.ok(Object.values(s.room.tally).every((n) => n === 0));
});

test('players who never voted are simply not counted', () => {
  const r = E.resolveVotes(['a', 'b', 'c', 'd'], { a: 'd', b: 'd' }, 'd');
  assert.deepEqual(r.tally, { a: 0, b: 0, c: 0, d: 2 });
  assert.equal(r.winner, 'crew');
  assert.equal(E.resolveVotes(['a', 'b'], { a: 'a' }, 'b').tally.a, 0, 'self-votes are ignored');
});

test('play again: same room, back to lobby, no leftovers, new round gets a new word and imposter', () => {
  const s = toVoting(4);
  uids(s).forEach((u) => vote(s, u, uids(s).find((x) => x !== u), true));
  assert.equal(s.room.phase, 'results');
  const code = s.room.code;
  s.run(E.playAgainOps, { uid: 'u2' }); // any player may press it
  assert.equal(s.room.phase, 'lobby');
  assert.equal(s.room.code, code);
  assert.deepEqual([s.secrets, s.votes], [{}, {}]);
  for (const k of ['imposterUid', 'winner', 'secretWord', 'tally']) assert.ok(!(k in s.room));
  assert.ok(Object.values(s.players).every((p) => !p.ready && !p.hasVoted));
  assert.deepEqual(s.run(E.playAgainOps, { uid: 'u2' }), { ok: true }, 'idempotent');
  start(s);
  assert.equal(s.room.round, 2);
  assert.equal(Object.keys(s.secrets).length, 4);
});

test('disconnects: away players do not block the round, and host transfers', () => {
  const s = lobby(4);
  start(s);
  for (const u of ['u0', 'u1', 'u2']) s.run(E.readyOps, { uid: u, ready: true });
  assert.equal(s.room.phase, 'role');
  s.run(E.presenceOps, { uid: 'u3', connected: false });
  assert.equal(s.players.u3.connected, false);
  assert.equal(s.room.phase, 'discussion', 'the away player no longer blocks the role phase');
  // host drops: host moves to the next connected player
  s.run(E.presenceOps, { uid: 'u0', connected: false });
  assert.equal(s.room.hostUid, 'u1');
  // coming back restores presence without taking host back
  s.run(E.presenceOps, { uid: 'u0', connected: true });
  assert.equal(s.players.u0.connected, true);
  assert.equal(s.room.hostUid, 'u1');
});

test('away players do not block voting either', () => {
  const s = toVoting(4);
  for (const u of ['u0', 'u1', 'u2']) vote(s, u, 'u3', true);
  assert.equal(s.room.phase, 'voting');
  s.run(E.presenceOps, { uid: 'u3', connected: false });
  assert.equal(s.room.phase, 'results');
});

test('leaving: lobby removes the player and transfers host; mid-game marks them left', () => {
  const s = lobby(3);
  s.run(E.leaveOps, { uid: 'u0' });
  assert.ok(!s.players.u0);
  assert.equal(s.room.hostUid, 'u1');
  s.run(E.leaveOps, { uid: 'u1' });
  assert.deepEqual(s.run(E.leaveOps, { uid: 'u2' }), { ok: true, deleteRoom: true });
  throwsCode(() => s.run(E.leaveOps, { uid: 'ghost' }), 'not-in-room');

  const g = toVoting(4);
  g.run(E.leaveOps, { uid: 'u0' });
  assert.equal(g.players.u0.left, true);
  assert.equal(g.room.hostUid, 'u1');
  g.run(E.presenceOps, { uid: 'u0', connected: true });
  assert.equal(g.players.u0.connected, false, 'a player who left on purpose stays left');
  const imp = imposterOf(g);
  for (const u of ['u1', 'u2', 'u3']) vote(g, u, u === imp ? ['u1', 'u2', 'u3'].find((x) => x !== imp) : imp, true);
  assert.equal(g.room.phase, 'results', 'a player who left does not block the vote');
  g.run(E.playAgainOps, { uid: 'u1' });
  assert.ok(!g.players.u0, 'players who left are dropped when the room goes back to the lobby');
});

test('outsiders cannot do anything', () => {
  const s = lobby(3);
  throwsCode(() => s.run(E.readyOps, { uid: 'stranger', ready: true }), 'not-in-room');
  throwsCode(() => s.run(E.startOps, { uid: 'stranger', pick: pickWord }), 'not-in-room');
  throwsCode(() => s.run(E.presenceOps, { uid: 'stranger', connected: true }), 'not-in-room');
});
