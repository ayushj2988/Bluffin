// All authoritative game rules, as PURE functions: (state, input) -> { ops, result }.
// index.js loads state inside a Firestore transaction, calls one of these, and applies the returned ops.
// Keeping rules free of Firestore lets tests/engine.test.js play whole games in memory.
//
// state = { code, room|null, players: {uid: doc}, secrets: {uid: doc}, votes: {uid: doc} }
// Times are milliseconds (server clock). ops are { kind: 'set'|'update'|'delete', col, id?, data? }.

export const PHASES = Object.freeze({ LOBBY: 'lobby', ROLE: 'role', DISCUSSION: 'discussion', VOTING: 'voting', RESULTS: 'results' });
export const ROLES = Object.freeze({ CREW: 'crew', IMPOSTER: 'imposter' });
export const WINNERS = Object.freeze({ CREW: 'crew', IMPOSTER: 'imposter' });
export const TIMINGS = Object.freeze({ roleMs: 45_000, discussionMs: 120_000, votingMs: 120_000, turnMs: 20_000 });
export const LIMITS = Object.freeze({
  minPlayers: 3,
  maxPlayers: 8,
  nameMax: 12,
  codeLength: 4,
});
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no O, 0, I, 1
export const COLORS = ['coral', 'teal', 'gold', 'lilac', 'sky', 'lime', 'pink', 'sand'];
export const DELETE = Symbol('delete-field');

export class EngineError extends Error {
  constructor(code, message) {
    super(message ?? code);
    this.name = 'EngineError';
    this.code = code;
  }
}
const fail = (code) => {
  throw new EngineError(code);
};

// ---------- small pure helpers ----------

export function shuffle(items, rng = Math.random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function makeCode(rng = Math.random) {
  let code = '';
  for (let i = 0; i < LIMITS.codeLength; i++) code += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
  return code;
}

export function cleanCode(input) {
  return [...String(input ?? '').toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join('').slice(0, LIMITS.codeLength);
}

export function cleanName(input) {
  // eslint-disable-next-line no-control-regex
  const n = String(input ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.nameMax);
  if (!n) fail('invalid-name');
  return n;
}

const sorted = (s) => Object.values(s.players).sort((a, b) => a.joinedAt - b.joinedAt || a.uid.localeCompare(b.uid));
const isActive = (p) => p.connected && !p.left;

function nextColor(players) {
  const used = new Set(players.map((p) => p.color));
  return COLORS.find((c) => !used.has(c)) ?? COLORS[0];
}

function newPlayer(uid, name, existing, now) {
  return { uid, name, color: nextColor(existing), ready: false, connected: true, left: false, hasVoted: false, joinedAt: now };
}

/** Suggested speaker: room.turn = { index, startedAt }, advancing every turnMs. Mirrors the client selector. */
export function currentTurn(room, presentUids, nowMs, turnMs = TIMINGS.turnMs) {
  const order = room.speakingOrder ?? [];
  const turn = room.turn ?? { index: 0, startedAt: nowMs };
  let index = turn.index + Math.floor(Math.max(0, nowMs - turn.startedAt) / turnMs);
  while (index < order.length && !presentUids.has(order[index])) index++;
  const finished = index >= order.length;
  return { index, finished, uid: finished ? null : order[index] };
}

/**
 * votes: { voterUid: targetUid }. Most votes is eliminated; crew wins only if that is the imposter.
 * A tie for first, or no votes at all, means the imposter wins. Players who never voted are not counted.
 */
export function resolveVotes(playerUids, votes, imposterUid) {
  const tally = Object.fromEntries(playerUids.map((u) => [u, 0]));
  for (const [voter, target] of Object.entries(votes)) {
    if (voter in tally && target in tally && voter !== target) tally[target] += 1;
  }
  const max = Math.max(0, ...Object.values(tally));
  const leaders = Object.keys(tally).filter((u) => tally[u] === max);
  const crewWins = max > 0 && leaders.length === 1 && leaders[0] === imposterUid;
  return { tally, winner: crewWins ? WINNERS.CREW : WINNERS.IMPOSTER };
}

// ---------- draft: records ops while keeping a live view of the new state ----------

function patchInto(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (v === DELETE) delete target[k];
    else target[k] = v;
  }
}

class Draft {
  constructor(state) {
    this.s = structuredClone(state);
    this.ops = [];
  }
  roomPatch(patch) {
    patchInto(this.s.room, patch);
    this.ops.push({ kind: 'update', col: 'room', data: patch });
  }
  setPlayer(uid, doc) {
    this.s.players[uid] = doc;
    this.ops.push({ kind: 'set', col: 'players', id: uid, data: doc });
  }
  patchPlayer(uid, patch) {
    patchInto(this.s.players[uid], patch);
    this.ops.push({ kind: 'update', col: 'players', id: uid, data: patch });
  }
  deletePlayer(uid) {
    delete this.s.players[uid];
    this.ops.push({ kind: 'delete', col: 'players', id: uid });
  }
  setSecret(uid, doc) {
    this.s.secrets[uid] = doc;
    this.ops.push({ kind: 'set', col: 'secrets', id: uid, data: doc });
  }
  patchSecret(uid, patch) {
    patchInto(this.s.secrets[uid], patch);
    this.ops.push({ kind: 'update', col: 'secrets', id: uid, data: patch });
  }
  deleteSecret(uid) {
    delete this.s.secrets[uid];
    this.ops.push({ kind: 'delete', col: 'secrets', id: uid });
  }
  setVote(uid, doc) {
    this.s.votes[uid] = doc;
    this.ops.push({ kind: 'set', col: 'votes', id: uid, data: doc });
  }
  deleteVote(uid) {
    delete this.s.votes[uid];
    this.ops.push({ kind: 'delete', col: 'votes', id: uid });
  }
  done(result) {
    return { ops: this.ops, result, room: this.s.room };
  }
}

const requireIn = (state, uid) => {
  const p = state.room ? state.players[uid] : null;
  if (!p) fail('not-in-room');
  return p;
};
const requireHost = (state, uid) => {
  if (state.room.hostUid !== uid) fail('not-host');
};

// ---------- shared transitions ----------

function resolveResults(d) {
  const { secrets, votes } = d.s;
  const imposterUid = Object.keys(secrets).find((u) => secrets[u].role === ROLES.IMPOSTER);
  if (!imposterUid) fail('internal');
  const word = Object.values(secrets).find((x) => x.role === ROLES.CREW)?.word ?? '';
  const voteMap = Object.fromEntries(Object.entries(votes).map(([u, v]) => [u, v.targetUid]));
  const { tally, winner } = resolveVotes(sorted(d.s).map((p) => p.uid), voteMap, imposterUid);
  // Imposter identity, word and tally become public only now.
  d.roomPatch({ phase: PHASES.RESULTS, phaseEndsAt: null, turn: null, imposterUid, winner, secretWord: word, tally });
}

function doAdvance(d, now) {
  const phase = d.s.room.phase;
  if (phase === PHASES.ROLE) {
    d.roomPatch({ phase: PHASES.DISCUSSION, phaseEndsAt: now + TIMINGS.discussionMs, turn: { index: 0, startedAt: now } });
    sorted(d.s).filter((p) => p.ready || p.hasVoted).forEach((p) => d.patchPlayer(p.uid, { ready: false, hasVoted: false }));
  } else if (phase === PHASES.DISCUSSION) {
    d.roomPatch({ phase: PHASES.VOTING, phaseEndsAt: now + TIMINGS.votingMs });
  } else if (phase === PHASES.VOTING) {
    resolveResults(d);
  } else fail('wrong-phase');
}

function maybeFinishRole(d, now) {
  if (d.s.room.phase !== PHASES.ROLE) return;
  const active = sorted(d.s).filter(isActive);
  if (active.length && active.every((p) => p.ready)) doAdvance(d, now);
}

function maybeFinishVoting(d, now) {
  if (d.s.room.phase !== PHASES.VOTING) return;
  const active = sorted(d.s).filter(isActive);
  if (active.length && active.every((p) => d.s.votes[p.uid]?.locked)) doAdvance(d, now);
}

function transferHost(d) {
  const players = sorted(d.s);
  const host = d.s.players[d.s.room.hostUid];
  if (host && isActive(host)) return;
  const next = players.find((p) => p.uid !== d.s.room.hostUid && isActive(p)) ?? players.find((p) => p.uid !== d.s.room.hostUid && !p.left);
  if (next) d.roomPatch({ hostUid: next.uid });
}

// ---------- operations (one per callable) ----------

export function createRoomOps({ code, uid, name, now }) {
  const room = {
    code,
    hostUid: uid,
    phase: PHASES.LOBBY,
    category: 'Food',
    difficulty: 'Medium',
    round: 0,
    phaseEndsAt: null,
    speakingOrder: [],
    turn: null,
    createdAt: now,
  };
  return {
    ops: [
      { kind: 'set', col: 'room', data: room },
      { kind: 'set', col: 'players', id: uid, data: newPlayer(uid, cleanName(name), [], now) },
    ],
    result: { code },
  };
}

export function joinOps(state, { uid, name, now }) {
  if (!state.room) fail('not-found');
  const d = new Draft(state);
  const existing = state.players[uid];
  if (existing) {
    // Same uid coming back (refresh or reconnect): restore, never duplicate.
    d.patchPlayer(uid, { connected: true, left: false });
    return d.done({ code: state.code });
  }
  const n = cleanName(name);
  if (state.room.phase !== PHASES.LOBBY) fail('already-started');
  const list = sorted(state);
  if (list.length >= LIMITS.maxPlayers) fail('room-full');
  if (list.some((p) => p.name.toLowerCase() === n.toLowerCase())) fail('name-taken');
  d.setPlayer(uid, newPlayer(uid, n, list, now));
  return d.done({ code: state.code });
}

export function leaveOps(state, { uid, now }) {
  requireIn(state, uid);
  const d = new Draft(state);
  if (state.room.phase === PHASES.LOBBY) {
    d.deletePlayer(uid);
    if (!Object.keys(d.s.players).length) return d.done({ ok: true, deleteRoom: true });
    transferHost(d);
  } else {
    // Mid-game the round keeps going; the player is marked as having left.
    d.patchPlayer(uid, { connected: false, left: true, ready: false });
    transferHost(d);
    maybeFinishRole(d, now);
    maybeFinishVoting(d, now);
  }
  return d.done({ ok: true });
}

export function settingsOps(state, { uid, category, difficulty, categories, difficulties }) {
  requireIn(state, uid);
  requireHost(state, uid);
  if (state.room.phase !== PHASES.LOBBY) fail('wrong-phase');
  const patch = {};
  if (category !== undefined) {
    if (!categories.includes(category)) fail('invalid-setting');
    patch.category = category;
  }
  if (difficulty !== undefined) {
    if (!difficulties.includes(difficulty)) fail('invalid-setting');
    patch.difficulty = difficulty;
  }
  const d = new Draft(state);
  if (Object.keys(patch).length) d.roomPatch(patch);
  return d.done({ ok: true });
}

/** Lobby: ready toggle. Role phase: "Continue" (ready = true). */
export function readyOps(state, { uid, ready, now }) {
  requireIn(state, uid);
  const d = new Draft(state);
  const phase = state.room.phase;
  if (phase === PHASES.LOBBY) d.patchPlayer(uid, { ready: !!ready });
  else if (phase === PHASES.ROLE) {
    d.patchPlayer(uid, { ready: true });
    maybeFinishRole(d, now);
  } else fail('wrong-phase');
  return d.done({ ok: true });
}

export function startOps(state, { uid, now, rng = Math.random, pick }) {
  requireIn(state, uid);
  requireHost(state, uid);
  if (state.room.phase !== PHASES.LOBBY) fail('wrong-phase');
  const all = sorted(state);
  const eligible = all.filter(isActive);
  if (eligible.length < LIMITS.minPlayers) fail('not-enough-players');

  const { word, hint } = pick(state.room.category, state.room.difficulty, rng);
  const imposterUid = eligible[Math.floor(rng() * eligible.length)].uid;

  const d = new Draft(state);
  d.roomPatch({
    phase: PHASES.ROLE,
    round: state.room.round + 1,
    phaseEndsAt: now + TIMINGS.roleMs,
    speakingOrder: shuffle(all.map((p) => p.uid), rng),
    turn: null,
    imposterUid: DELETE,
    winner: DELETE,
    secretWord: DELETE,
    tally: DELETE,
  });
  Object.keys(state.votes).forEach((u) => d.deleteVote(u));
  Object.keys(state.secrets).filter((u) => !state.players[u]).forEach((u) => d.deleteSecret(u));
  for (const p of all) {
    d.patchPlayer(p.uid, { ready: false, hasVoted: false });
    // The crew gets the word. The imposter gets only a hint and never the word.
    d.setSecret(p.uid, p.uid === imposterUid ? { role: ROLES.IMPOSTER, hint, round: d.s.room.round } : { role: ROLES.CREW, word, round: d.s.room.round });
  }
  return d.done({ ok: true });
}

/**
 * Idempotent. Advances only if phase and round still match AND server time is past phaseEndsAt,
 * or the host ends discussion early. Safe to call from every client at once.
 */
export function advanceOps(state, { uid, phase, round, early = false, now }) {
  requireIn(state, uid);
  const room = state.room;
  if (room.phase !== phase || room.round !== round) return { ops: [], result: { advanced: false, reason: 'stale' } };
  if (early) {
    requireHost(state, uid);
    if (room.phase !== PHASES.DISCUSSION) fail('wrong-phase');
  } else if (!room.phaseEndsAt || now < room.phaseEndsAt) {
    return { ops: [], result: { advanced: false, reason: 'too-early' } };
  }
  const d = new Draft(state);
  doAdvance(d, now);
  return d.done({ advanced: true });
}

/** The current suggested speaker says they are done. */
export function turnOps(state, { uid, fromIndex, now }) {
  requireIn(state, uid);
  if (state.room.phase !== PHASES.DISCUSSION) return { ops: [], result: { advanced: false, reason: 'stale' } };
  const t = currentTurn(state.room, new Set(Object.keys(state.players)), now);
  if (t.finished || t.uid !== uid) return { ops: [], result: { advanced: false, reason: 'not-your-turn' } };
  if (t.index !== fromIndex) return { ops: [], result: { advanced: false, reason: 'stale' } };
  const d = new Draft(state);
  d.roomPatch({ turn: { index: fromIndex + 1, startedAt: now } });
  return d.done({ advanced: true });
}

export function voteOps(state, { uid, targetUid, lock = false, now }) {
  requireIn(state, uid);
  if (state.room.phase !== PHASES.VOTING) fail('wrong-phase');
  const mine = state.secrets[uid];
  if (!mine) fail('not-in-room');
  if (mine.locked) fail('vote-locked');
  const target = targetUid ?? mine.vote;
  if (!target || target === uid || !state.players[target]) fail('invalid-vote');
  const d = new Draft(state);
  d.setVote(uid, { targetUid: target, locked: !!lock });
  d.patchSecret(uid, { vote: target, locked: !!lock }); // own-readable copy; clients can never read votes/
  d.patchPlayer(uid, { hasVoted: true }); // boolean only
  maybeFinishVoting(d, now);
  return d.done({ ok: true });
}

export function playAgainOps(state, { uid }) {
  requireIn(state, uid);
  if (state.room.phase === PHASES.LOBBY) return { ops: [], result: { ok: true } };
  if (state.room.phase !== PHASES.RESULTS) fail('wrong-phase');
  const d = new Draft(state);
  Object.keys(state.secrets).forEach((u) => d.deleteSecret(u));
  Object.keys(state.votes).forEach((u) => d.deleteVote(u));
  for (const p of sorted(state)) {
    if (p.left) d.deletePlayer(p.uid);
    else d.patchPlayer(p.uid, { ready: false, hasVoted: false });
  }
  d.roomPatch({
    phase: PHASES.LOBBY,
    phaseEndsAt: null,
    speakingOrder: [],
    turn: null,
    imposterUid: DELETE,
    winner: DELETE,
    secretWord: DELETE,
    tally: DELETE,
  });
  transferHost(d);
  return d.done({ ok: true });
}

/** Presence, driven by the socket layer: a player's connection dropped (grace period over) or came back. */
export function presenceOps(state, { uid, connected, now }) {
  const me = requireIn(state, uid);
  const d = new Draft(state);
  if (me.left) return d.done({ ok: true }); // someone who left on purpose stays left
  if (me.connected !== connected) d.patchPlayer(uid, { connected });
  if (!connected) {
    transferHost(d);
    maybeFinishRole(d, now);
    maybeFinishVoting(d, now);
  }
  return d.done({ ok: true });
}
