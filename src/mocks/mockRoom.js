// MOCK SERVER. Implements the same interface as the real socket service, and plays
// the role of the Node server: it owns roles, words, votes, timers and results, and only
// releases secret data the way the real rules would (own secret only, results fields only at results).
//
// Bots join, ready up, take turns, vote and call advancePhase like other clients would.
// State is kept in sessionStorage so a refresh restores the room (same uid, same state).

import { CATEGORIES, DIFFICULTIES, LIMITS, PHASES, ROLES, TIMINGS, WINNERS } from '../game/constants';
import { isNameTaken, isValidCode, makeRoomCode, nextColor, normalizeCode, normalizeName, shuffle } from '../game/orderUtils';
import { currentTurn } from '../game/selectors';
import { ServiceError } from '../services/errors';
import { BOTS, DEMO_ROOMS, botUid } from './mockPlayers';
import { pickWord } from './mockWords';

const STORE_KEY = 'imposter.mock.session.v1';
const UID_KEY = 'imposter.mock.uid';
const NAME_KEY = 'imposter.name';
const SKEW_MS = 2300; // mock server clock runs ahead of the browser clock, to exercise useServerClock

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (min, max) => min + Math.random() * (max - min);
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

const safe = (fn, fallback = null) => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

function loadUid() {
  let uid = safe(() => sessionStorage.getItem(UID_KEY));
  if (!uid) {
    uid = `me-${Math.random().toString(36).slice(2, 8)}`;
    safe(() => sessionStorage.setItem(UID_KEY, uid));
  }
  return uid;
}

const loadDb = () => safe(() => JSON.parse(sessionStorage.getItem(STORE_KEY))?.db ?? null);
const savedName = () => safe(() => localStorage.getItem(NAME_KEY)) || 'Ayush';

export function createMockRoomService() {
  const myUid = loadUid();
  let db = loadDb();
  let failNext = false;

  const sessionCbs = new Set();
  const roomSubs = new Set();
  const secretSubs = new Set();

  const serverNow = () => Date.now() + SKEW_MS;
  const err = (code) => new ServiceError(code);

  // ---------- plumbing ----------

  const playerList = () => (db ? Object.values(db.players).sort((a, b) => a.joinedAt - b.joinedAt) : []);
  // Public player docs never expose the bot flag.
  const publicPlayers = () => playerList().map(({ bot, ...p }) => ({ ...p }));

  function persist() {
    safe(() => {
      if (db) sessionStorage.setItem(STORE_KEY, JSON.stringify({ db }));
      else sessionStorage.removeItem(STORE_KEY);
    });
  }

  function deliverRoom(sub) {
    if (db && db.room.code === sub.code) sub.onSnapshot({ room: clone(db.room), players: publicPlayers() });
    else sub.onSnapshot({ room: null, players: [] });
  }

  // Only the caller's own secret is ever delivered.
  function deliverSecret(sub) {
    if (db && db.room.code === sub.code && sub.uid === myUid) sub.onSecret(clone(db.secrets[myUid] ?? null));
    else sub.onSecret(null);
  }

  function commit({ session = false } = {}) {
    persist();
    roomSubs.forEach(deliverRoom);
    secretSubs.forEach(deliverSecret);
    if (session) sessionCbs.forEach((cb) => cb(sessionState()));
  }

  const sessionState = () => ({ ready: true, uid: myUid, code: db?.room.code ?? null });

  async function gate() {
    await sleep(rand(150, 350)); // simulated network latency
    if (failNext) {
      failNext = false;
      throw err('network');
    }
  }

  function validName(name) {
    const n = normalizeName(name);
    if (!n) throw err('invalid-name');
    return n;
  }

  function assertIn(code) {
    if (!db || db.room.code !== code || !db.players[myUid]) throw err('not-in-room');
  }

  const assertHost = () => {
    if (db.room.hostUid !== myUid) throw err('not-host');
  };

  // ---------- db construction ----------

  function newDb(code, hostUid) {
    return {
      room: {
        code,
        hostUid,
        phase: PHASES.LOBBY,
        category: 'Food',
        difficulty: 'Medium',
        round: 0,
        phaseEndsAt: null,
        speakingOrder: [],
        turn: null,
        createdAt: serverNow(),
      },
      players: {},
      secrets: {},
      votes: {},
      hidden: null,
      bots: {},
      seq: 0,
      autoFill: 0,
      nextBotAt: 0,
      startAt: 0,
      turnBot: null,
    };
  }

  function addPlayer(uid, name, { bot = false, color, ready = false } = {}) {
    db.players[uid] = {
      uid,
      name,
      color: nextColor(playerList(), color),
      ready,
      connected: true,
      hasVoted: false,
      joinedAt: db.seq++,
      bot,
    };
  }

  function addBot({ ready = false } = {}) {
    const taken = new Set(playerList().map((p) => p.name.toLowerCase()));
    const bot = BOTS.find((b) => !taken.has(b.name.toLowerCase()));
    if (!bot || playerList().length >= LIMITS.maxPlayers) return false;
    addPlayer(botUid(bot.name), bot.name, { bot: true, color: bot.color, ready });
    db.bots[botUid(bot.name)] = { readyAt: serverNow() + rand(800, 3500) };
    return true;
  }

  // ---------- game rules (server authority) ----------

  function resetFlags(ready = false) {
    playerList().forEach((p) => {
      db.players[p.uid].ready = ready;
      db.players[p.uid].hasVoted = false;
    });
  }

  function scheduleBots(kind) {
    const now = serverNow();
    db.bots = {};
    playerList()
      .filter((p) => p.bot)
      .forEach((p) => {
        db.bots[p.uid] =
          kind === 'role' ? { readyAt: now + rand(1500, 7000) } : kind === 'voting' ? { voteAt: now + rand(4000, 45000) } : kind === 'lobby' ? { readyAt: now + rand(800, 2500) } : {};
      });
  }

  function buildSecrets() {
    const { imposterUid, word, hint } = db.hidden;
    const next = {};
    playerList().forEach((p) => {
      const prev = db.secrets[p.uid] ?? {};
      const base = p.uid === imposterUid ? { role: ROLES.IMPOSTER, hint } : { role: ROLES.CREW, word };
      next[p.uid] = { ...base, ...(prev.vote ? { vote: prev.vote, locked: !!prev.locked } : {}) };
    });
    db.secrets = next;
  }

  function startInternal({ imposterUid } = {}) {
    const r = db.room;
    const list = playerList();
    const { word, hint } = pickWord(r.category, r.difficulty);
    db.hidden = { imposterUid: imposterUid ?? list[Math.floor(Math.random() * list.length)].uid, word, hint };
    db.secrets = {};
    db.votes = {};
    buildSecrets();
    r.round += 1;
    r.phase = PHASES.ROLE;
    r.phaseEndsAt = serverNow() + TIMINGS.roleMs;
    r.speakingOrder = shuffle(list.map((p) => p.uid));
    r.turn = null;
    ['imposterUid', 'winner', 'secretWord', 'tally'].forEach((k) => delete r[k]);
    resetFlags();
    scheduleBots('role');
    db.startAt = 0;
  }

  function resolve() {
    const r = db.room;
    const tally = {};
    playerList().forEach((p) => (tally[p.uid] = 0));
    Object.values(db.votes).forEach((v) => {
      if (v.targetUid in tally) tally[v.targetUid] += 1;
    });
    const max = Math.max(0, ...Object.values(tally));
    const leaders = Object.keys(tally).filter((u) => tally[u] === max);
    // Most votes is eliminated. Tie for first, or nobody voted: imposter wins.
    const crewWins = max > 0 && leaders.length === 1 && leaders[0] === db.hidden.imposterUid;
    Object.assign(r, {
      phase: PHASES.RESULTS,
      phaseEndsAt: null,
      turn: null,
      imposterUid: db.hidden.imposterUid,
      winner: crewWins ? WINNERS.CREW : WINNERS.IMPOSTER,
      secretWord: db.hidden.word,
      tally,
    });
    db.bots = {};
  }

  function doAdvance() {
    const r = db.room;
    const now = serverNow();
    if (r.phase === PHASES.ROLE) {
      r.phase = PHASES.DISCUSSION;
      r.phaseEndsAt = now + TIMINGS.discussionMs;
      r.turn = { index: 0, startedAt: now };
      resetFlags();
      scheduleBots('discussion');
      db.turnBot = null;
    } else if (r.phase === PHASES.DISCUSSION) {
      r.phase = PHASES.VOTING;
      r.phaseEndsAt = now + TIMINGS.votingMs;
      resetFlags();
      scheduleBots('voting');
    } else if (r.phase === PHASES.VOTING) {
      resolve();
    }
  }

  const activePlayers = () => playerList().filter((p) => p.connected);

  function maybeFinishRole() {
    if (db.room.phase !== PHASES.ROLE) return;
    const active = activePlayers();
    if (active.length && active.every((p) => p.ready)) doAdvance();
  }

  function maybeFinishVoting() {
    if (db.room.phase !== PHASES.VOTING) return;
    const active = activePlayers();
    if (active.length && active.every((p) => db.votes[p.uid]?.locked)) doAdvance();
  }

  function transferHostIfNeeded() {
    const r = db.room;
    if (db.players[r.hostUid]?.connected) return;
    const next = playerList().find((p) => p.connected && p.uid !== r.hostUid);
    if (next) r.hostUid = next.uid;
  }

  function finishTurnInternal(fromIndex) {
    const now = serverNow();
    const t = currentTurn(db.room, publicPlayers(), now);
    if (t.finished || t.index !== fromIndex) return false;
    db.room.turn = { index: fromIndex + 1, startedAt: now };
    return true;
  }

  function botVote(uid) {
    const imposter = db.hidden.imposterUid;
    const others = playerList().filter((p) => p.uid !== uid);
    let target;
    if (uid !== imposter && Math.random() < 0.55) target = imposter;
    else target = others[Math.floor(Math.random() * others.length)].uid;
    db.votes[uid] = { targetUid: target, locked: true };
    db.players[uid].hasVoted = true;
  }

  // ---------- bots (act like other clients) ----------

  function tick() {
    if (!db) return;
    const r = db.room;
    const now = serverNow();
    let dirty = false;

    if (r.phase === PHASES.LOBBY) {
      if (playerList().length < db.autoFill && now >= db.nextBotAt) {
        addBot();
        db.nextBotAt = now + rand(900, 1800);
        dirty = true;
      }
      playerList()
        .filter((p) => p.bot && !p.ready && db.bots[p.uid]?.readyAt <= now)
        .forEach((p) => {
          db.players[p.uid].ready = true;
          dirty = true;
        });
      // A bot host starts the round shortly after you ready up.
      const host = db.players[r.hostUid];
      if (host?.bot) {
        const me = db.players[myUid];
        if (me?.ready && playerList().length >= LIMITS.minPlayers) {
          if (!db.startAt) db.startAt = now + 2500;
          else if (now >= db.startAt) {
            startInternal();
            dirty = true;
          }
        } else db.startAt = 0;
      }
    } else if (r.phase === PHASES.ROLE) {
      playerList()
        .filter((p) => p.bot && !p.ready && db.bots[p.uid]?.readyAt <= now)
        .forEach((p) => {
          db.players[p.uid].ready = true;
          dirty = true;
        });
      maybeFinishRole();
    } else if (r.phase === PHASES.DISCUSSION) {
      const t = currentTurn(r, publicPlayers(), now);
      const speaker = t.finished ? null : db.players[t.uid];
      if (speaker?.bot) {
        if (!db.turnBot || db.turnBot.index !== t.index) db.turnBot = { index: t.index, at: now + rand(6000, 15000) };
        else if (now >= db.turnBot.at) {
          finishTurnInternal(t.index);
          db.turnBot = null;
          dirty = true;
        }
      } else db.turnBot = null;
    } else if (r.phase === PHASES.VOTING) {
      playerList()
        .filter((p) => p.bot && p.connected && !db.votes[p.uid] && db.bots[p.uid]?.voteAt <= now)
        .forEach((p) => {
          botVote(p.uid);
          dirty = true;
        });
      maybeFinishVoting();
    }

    // Bots also call advancePhase when the countdown is over (after a lag, so your client usually wins).
    if (db.room.phaseEndsAt && now > db.room.phaseEndsAt + 1500) {
      doAdvance();
      dirty = true;
    }
    if (dirty || r.phase !== db.room.phase) commit();
    else persist();
  }

  let ticker = setInterval(tick, 500);
  if (import.meta.hot) import.meta.hot.dispose(() => clearInterval(ticker));

  // ---------- public interface ----------

  const service = {
    /** Fires immediately and whenever the uid or current room code changes. */
    subscribeSession(cb) {
      sessionCbs.add(cb);
      const t = setTimeout(() => cb(sessionState()), 0);
      return () => {
        clearTimeout(t);
        sessionCbs.delete(cb);
      };
    },

    /** Public room doc + players. `room: null` means the room no longer exists. */
    subscribeRoom(code, { onSnapshot, onError }) {
      const sub = { code, onSnapshot, onError };
      roomSubs.add(sub);
      const t = setTimeout(() => deliverRoom(sub), rand(80, 200));
      return () => {
        clearTimeout(t);
        roomSubs.delete(sub);
      };
    },

    /** Only the caller's own secret doc. */
    subscribeSecret(code, uid, { onSecret, onError }) {
      const sub = { code, uid, onSecret, onError };
      secretSubs.add(sub);
      const t = setTimeout(() => deliverSecret(sub), rand(80, 200));
      return () => {
        clearTimeout(t);
        secretSubs.delete(sub);
      };
    },

    /** Offset in ms to add to Date.now() to get server time. */
    async syncClock() {
      await sleep(rand(40, 120));
      return SKEW_MS;
    },

    async createRoom({ name }) {
      await gate();
      const n = validName(name);
      db = newDb(makeRoomCode(), myUid);
      addPlayer(myUid, n);
      db.autoFill = 6;
      db.nextBotAt = serverNow() + 1200;
      commit({ session: true });
      return { code: db.room.code };
    },

    async joinRoom({ code, name }) {
      await gate();
      const n = validName(name);
      const c = normalizeCode(code);
      if (!isValidCode(c)) throw err('invalid-code');
      if (db && db.room.code === c && db.players[myUid]) return { code: c };
      const demo = DEMO_ROOMS[c];
      if (!demo) throw err('not-found');
      if (demo.phase !== PHASES.LOBBY) throw err('already-started');
      if (demo.bots.length >= LIMITS.maxPlayers) throw err('room-full');
      if (demo.bots.some((b) => b.toLowerCase() === n.toLowerCase())) throw err('name-taken');
      db = newDb(c, botUid(demo.host));
      demo.bots.forEach((b) => addPlayer(botUid(b), b, { bot: true, color: BOTS.find((x) => x.name === b)?.color, ready: true }));
      addPlayer(myUid, n);
      commit({ session: true });
      return { code: c };
    },

    async leaveRoom(code) {
      await gate();
      if (db && db.room.code === code) db = null;
      commit({ session: true });
      return true;
    },

    async updateSettings(code, { category, difficulty }) {
      await gate();
      assertIn(code);
      assertHost();
      if (db.room.phase !== PHASES.LOBBY) throw err('wrong-phase');
      if (category !== undefined) {
        if (!CATEGORIES.includes(category)) throw err('wrong-phase');
        db.room.category = category;
      }
      if (difficulty !== undefined) {
        if (!DIFFICULTIES.includes(difficulty)) throw err('wrong-phase');
        db.room.difficulty = difficulty;
      }
      commit();
      return true;
    },

    /** Lobby: ready toggle. Role: Continue (ready = true). */
    async setReady(code, ready) {
      await gate();
      assertIn(code);
      const phase = db.room.phase;
      if (phase === PHASES.LOBBY) db.players[myUid].ready = !!ready;
      else if (phase === PHASES.ROLE) {
        db.players[myUid].ready = true;
        maybeFinishRole();
      } else throw err('wrong-phase');
      commit();
      return true;
    },

    async startGame(code) {
      await gate();
      assertIn(code);
      assertHost();
      if (db.room.phase !== PHASES.LOBBY) throw err('wrong-phase');
      if (playerList().length < LIMITS.minPlayers) throw err('not-enough-players');
      startInternal();
      commit();
      return true;
    },

    /**
     * Idempotent. Advances only if the phase and round still match and server time is past
     * phaseEndsAt, or the host ends discussion early. Never throws for "someone else got there first".
     */
    async advancePhase(code, { phase, round, early = false }) {
      await gate();
      assertIn(code);
      const r = db.room;
      if (r.phase !== phase || r.round !== round) return { advanced: false, reason: 'stale' };
      if (early) {
        assertHost();
        if (r.phase !== PHASES.DISCUSSION) throw err('wrong-phase');
      } else if (!r.phaseEndsAt || serverNow() < r.phaseEndsAt) {
        return { advanced: false, reason: 'too-early' };
      }
      doAdvance();
      commit();
      return { advanced: true };
    },

    /** The current suggested speaker says they are done (a variant of advancePhase on the server). */
    async finishTurn(code, fromIndex) {
      await gate();
      assertIn(code);
      if (db.room.phase !== PHASES.DISCUSSION) return { advanced: false, reason: 'stale' };
      const t = currentTurn(db.room, publicPlayers(), serverNow());
      if (t.uid !== myUid) return { advanced: false, reason: 'not-your-turn' };
      const advanced = finishTurnInternal(fromIndex);
      commit();
      return { advanced };
    },

    /** Private vote. lock:true makes it final. Changing is allowed until locked. */
    async submitVote(code, { targetUid, lock = false }) {
      await gate();
      assertIn(code);
      if (db.room.phase !== PHASES.VOTING) throw err('wrong-phase');
      const mine = db.secrets[myUid] ?? {};
      if (mine.locked) throw err('vote-locked');
      const target = targetUid ?? mine.vote;
      if (!target || target === myUid || !db.players[target]) throw err('invalid-vote');
      db.votes[myUid] = { targetUid: target, locked: !!lock };
      db.secrets[myUid] = { ...mine, vote: target, locked: !!lock };
      db.players[myUid].hasVoted = true;
      maybeFinishVoting();
      commit();
      return { ok: true };
    },

    async playAgain(code) {
      await gate();
      assertIn(code);
      const r = db.room;
      if (r.phase === PHASES.LOBBY) return { ok: true };
      if (r.phase !== PHASES.RESULTS) throw err('wrong-phase');
      ['imposterUid', 'winner', 'secretWord', 'tally'].forEach((k) => delete r[k]);
      r.phase = PHASES.LOBBY;
      r.phaseEndsAt = null;
      r.speakingOrder = [];
      r.turn = null;
      db.secrets = {};
      db.votes = {};
      db.hidden = null;
      resetFlags();
      scheduleBots('lobby');
      db.startAt = 0;
      commit();
      return { ok: true };
    },

    async getVoiceToken(code) {
      await gate();
      assertIn(code);
      return { token: 'mock-token', url: 'mock://livekit', room: code };
    },
  };

  // ---------- dev tools (mock only; the real service has no `dev`) ----------

  function devSeed(screen, { as = 'crew', outcome = 'crew' } = {}) {
    db = newDb('K7QX', myUid);
    addPlayer(myUid, savedName(), { color: 'coral', ready: true });
    ['Mira', 'Juno', 'Kabir', 'Sana', 'Dev'].forEach((n) => addPlayer(botUid(n), n, { bot: true, color: BOTS.find((b) => b.name === n).color, ready: n !== 'Dev' }));
    if (screen === 'lobby') return;
    startInternal({ imposterUid: botUid('Juno') });
    if (as === 'imposter') reassign(myUid);
    if (screen === 'role') return;
    doAdvance();
    if (screen === 'talk') return;
    doAdvance();
    if (screen === 'vote') return;
    const vote = (uid, target) => {
      db.votes[uid] = { targetUid: botUid(target), locked: true };
      db.players[uid].hasVoted = true;
    };
    const everyone = playerList().map((p) => p.uid);
    const top = outcome === 'crew' ? 'Juno' : 'Kabir';
    everyone.forEach((uid) => vote(uid, uid === botUid(top) ? 'Mira' : top));
    resolve();
  }

  function reassign(uid) {
    db.hidden.imposterUid = uid;
    buildSecrets();
  }

  service.dev = {
    jump(screen, opts) {
      devSeed(screen, opts);
      commit({ session: true });
    },
    reset() {
      db = null;
      commit({ session: true });
    },
    addBot() {
      if (db?.room.phase === PHASES.LOBBY && addBot()) commit();
    },
    removeBot() {
      if (db?.room.phase !== PHASES.LOBBY) return;
      const bot = [...playerList()].reverse().find((p) => p.bot && p.uid !== db.room.hostUid);
      if (bot) {
        delete db.players[bot.uid];
        commit();
      }
    },
    /** Toggle the host (if it is a bot) or the first bot between away and connected. */
    toggleAway() {
      if (!db) return;
      const host = db.players[db.room.hostUid];
      const target = host?.bot ? host : playerList().find((p) => p.bot);
      if (!target) return;
      target.connected = !target.connected;
      transferHostIfNeeded();
      maybeFinishRole();
      maybeFinishVoting();
      commit();
    },
    skipTimer() {
      if (db?.room.phaseEndsAt) {
        db.room.phaseEndsAt = serverNow();
        commit();
      }
    },
    setRole(role) {
      if (!db?.hidden) return;
      const current = db.hidden.imposterUid;
      if (role === ROLES.IMPOSTER) reassign(myUid);
      else if (current === myUid) reassign(botUid('Juno'));
      commit();
    },
    failNext() {
      failNext = true;
    },
  };

  return service;
}
