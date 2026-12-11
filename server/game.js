// GameServer: all rooms live here, in memory. It is the only authority on roles, words, timers, votes and results.
// It knows nothing about sockets: it is given `send(uid, message)` and is told when a user connects or disconnects.
//
// What clients are ever sent (this is the whole privacy model):
//   room     public room doc. imposterUid / winner / secretWord / tally exist only once the phase is results
//   players  public player docs (name, color, ready, connected, hasVoted as a boolean)
//   secret   ONLY that player's own secret (role + word or hint, and their own vote)
// Individual votes and other players' secrets are never sent to anyone.

import * as E from './engine.js';
import { CATEGORIES, DIFFICULTIES, pickWord } from './wordbank.js';
import { applyOps } from './store.js';

const DEFAULTS = {
  graceMs: 8_000, // a dropped connection has this long to come back (refresh) before the player is marked away
  lobbyAwayMs: 60_000, // away this long in the lobby -> removed
  idleRoomMs: 15 * 60_000, // nobody connected this long -> room deleted
  maxRooms: 1_000,
  tickMs: 1_000,
};

export class GameServer {
  constructor({ now = Date.now, rng = Math.random, pick = pickWord, voice = null, send = () => {}, ...opts } = {}) {
    this.now = now;
    this.rng = rng;
    this.pick = pick;
    this.voice = voice;
    this.send = send;
    this.opt = { ...DEFAULTS, ...opts };
    this.rooms = new Map(); // code -> { state, lastActive, awaySince }
    this.userRoom = new Map(); // uid -> code
    this.live = new Set(); // uids with at least one open connection
    this.grace = new Map(); // uid -> timer
    this.timer = null;
  }

  start() {
    this.timer = setInterval(() => this.tick(), this.opt.tickMs);
    this.timer.unref?.();
  }

  stop() {
    clearInterval(this.timer);
    this.grace.forEach(clearTimeout);
    this.grace.clear();
  }

  // ---------- plumbing ----------

  entryFor(uid) {
    const code = this.userRoom.get(uid);
    return code ? this.rooms.get(code) : undefined;
  }

  /** Run one engine operation on a room, apply its ops, and push the new state to the players. */
  run(entry, fn) {
    const now = this.now();
    const res = fn(entry.state, now);
    applyOps(entry.state, res.ops);
    entry.lastActive = now;
    if (res.ops.length) this.push(entry);
    return res.result;
  }

  /** Public view of a room, identical for everyone in it. */
  publicView(entry) {
    const { state } = entry;
    const players = Object.values(state.players)
      .sort((a, b) => a.joinedAt - b.joinedAt || a.uid.localeCompare(b.uid))
      .map((p) => ({ ...p }));
    return { room: structuredClone(state.room), players };
  }

  /** One message per player: public room + players + that player's OWN secret, applied together by the client. */
  push(entry) {
    if (!entry.state.room) return;
    const view = this.publicView(entry);
    for (const p of view.players) if (!p.left) this.sendState(entry, p.uid, view);
  }

  pushTo(entry, uid) {
    const p = entry.state.players[uid];
    if (!p || p.left || !entry.state.room) return;
    this.sendState(entry, uid, this.publicView(entry));
  }

  sendState(entry, uid, view) {
    this.send(uid, { type: 'state', ...view, secret: structuredClone(entry.state.secrets[uid] ?? null) });
  }

  // ---------- connections ----------

  /** A user opened a connection (first socket, or a reconnect/refresh). Returns the room they are in, if any. */
  connect(uid) {
    clearTimeout(this.grace.get(uid));
    this.grace.delete(uid);
    this.live.add(uid);
    const entry = this.entryFor(uid);
    if (!entry) {
      this.userRoom.delete(uid);
      return { code: null };
    }
    const p = entry.state.players[uid];
    if (!p || p.left) {
      this.userRoom.delete(uid);
      return { code: null };
    }
    delete entry.awaySince[uid];
    if (!p.connected) this.run(entry, (s, now) => E.presenceOps(s, { uid, connected: true, now }));
    entry.lastActive = this.now();
    this.pushTo(entry, uid);
    return { code: entry.state.code };
  }

  /** The user's last connection closed. After a short grace period they are marked away. */
  disconnect(uid) {
    this.live.delete(uid);
    const entry = this.entryFor(uid);
    if (!entry) return;
    clearTimeout(this.grace.get(uid));
    const timer = setTimeout(() => {
      this.grace.delete(uid);
      if (this.live.has(uid)) return;
      const e = this.entryFor(uid);
      if (!e?.state.players[uid]) return;
      this.run(e, (s, now) => E.presenceOps(s, { uid, connected: false, now }));
      e.awaySince[uid] = this.now();
    }, this.opt.graceMs);
    timer.unref?.();
    this.grace.set(uid, timer);
  }

  // ---------- calls ----------

  async call(uid, name, data = {}) {
    try {
      return { ok: true, result: await this.dispatch(uid, name, data ?? {}) };
    } catch (e) {
      if (e instanceof E.EngineError) return { ok: false, code: e.code };
      console.error('Unexpected error in', name, e);
      return { ok: false, code: 'internal' };
    }
  }

  requireEntry(uid, code) {
    const entry = this.entryFor(uid);
    if (!entry || (code !== undefined && E.cleanCode(code) !== entry.state.code)) throw new E.EngineError('not-in-room');
    return entry;
  }

  async dispatch(uid, name, data) {
    const now = this.now();
    switch (name) {
      case 'time':
        return { serverNow: now };

      case 'createRoom': {
        if (this.rooms.size >= this.opt.maxRooms) throw new E.EngineError('server-busy');
        let code;
        do code = E.makeCode(this.rng);
        while (this.rooms.has(code));
        const res = E.createRoomOps({ code, uid, name: data.name, now }); // validates the name before anything changes
        this.leaveCurrent(uid);
        const entry = { state: { code, room: null, players: {}, secrets: {}, votes: {} }, lastActive: now, awaySince: {} };
        applyOps(entry.state, res.ops);
        this.rooms.set(code, entry);
        this.userRoom.set(uid, code);
        this.push(entry);
        return res.result;
      }

      case 'joinRoom': {
        const code = E.cleanCode(data.code);
        if (code.length !== E.LIMITS.codeLength) throw new E.EngineError('invalid-code');
        const entry = this.rooms.get(code);
        if (!entry) throw new E.EngineError('not-found');
        const result = this.run(entry, (s, n) => E.joinOps(s, { uid, name: data.name, now: n }));
        if (this.userRoom.get(uid) !== code) this.leaveCurrent(uid);
        this.userRoom.set(uid, code);
        delete entry.awaySince[uid];
        this.pushTo(entry, uid);
        return result;
      }

      case 'leaveRoom': {
        const entry = this.requireEntry(uid, data.code);
        const code = entry.state.code;
        const result = this.run(entry, (s, n) => E.leaveOps(s, { uid, now: n }));
        this.userRoom.delete(uid);
        this.send(uid, { type: 'gone', code });
        if (result.deleteRoom) this.rooms.delete(code);
        return { ok: true };
      }

      case 'updateSettings': {
        const entry = this.requireEntry(uid, data.code);
        return this.run(entry, (s) =>
          E.settingsOps(s, { uid, category: data.category, difficulty: data.difficulty, categories: CATEGORIES, difficulties: DIFFICULTIES }),
        );
      }
      case 'setReady':
        return this.run(this.requireEntry(uid, data.code), (s, n) => E.readyOps(s, { uid, ready: data.ready, now: n }));
      case 'startGame':
        return this.run(this.requireEntry(uid, data.code), (s, n) => E.startOps(s, { uid, now: n, rng: this.rng, pick: this.pick }));
      case 'advancePhase':
        return this.run(this.requireEntry(uid, data.code), (s, n) =>
          E.advanceOps(s, { uid, phase: data.phase, round: data.round, early: !!data.early, now: n }),
        );
      case 'finishTurn':
        return this.run(this.requireEntry(uid, data.code), (s, n) => E.turnOps(s, { uid, fromIndex: data.fromIndex, now: n }));
      case 'submitVote':
        return this.run(this.requireEntry(uid, data.code), (s, n) =>
          E.voteOps(s, { uid, targetUid: data.targetUid, lock: !!data.lock, now: n }),
        );
      case 'playAgain':
        return this.run(this.requireEntry(uid, data.code), (s, n) => E.playAgainOps(s, { uid, now: n }));

      case 'getVoiceToken': {
        const entry = this.requireEntry(uid, data.code);
        const { room, players } = entry.state;
        if (!players[uid] || players[uid].left) throw new E.EngineError('not-in-room');
        if (!['discussion', 'voting'].includes(room.phase)) throw new E.EngineError('wrong-phase');
        if (!this.voice) throw new E.EngineError('voice-unavailable');
        return this.voice.createToken({ uid, name: players[uid].name, code: room.code });
      }

      default:
        throw new E.EngineError('unknown');
    }
  }

  /** Remove a player from whatever room they are in (they are moving to another). */
  leaveCurrent(uid) {
    const entry = this.entryFor(uid);
    if (!entry) return;
    const code = entry.state.code;
    try {
      const result = this.run(entry, (s, n) => E.leaveOps(s, { uid, now: n }));
      if (result.deleteRoom) this.rooms.delete(code);
    } catch {
      /* not in that room any more */
    }
    this.userRoom.delete(uid);
  }

  // ---------- timers and cleanup ----------

  /** Server-side clock: phases end when the server says so, whether or not any client asks. */
  tick() {
    const now = this.now();
    for (const [code, entry] of this.rooms) {
      const { room, players } = entry.state;
      const members = Object.values(players);

      if (room.phaseEndsAt && now >= room.phaseEndsAt) {
        const member = members.find((p) => !p.left);
        if (member) {
          try {
            this.run(entry, (s, n) => E.advanceOps(s, { uid: member.uid, phase: room.phase, round: room.round, now: n }));
          } catch (e) {
            console.error('Phase advance failed', code, e);
          }
        }
      }

      if (room.phase === 'lobby') {
        for (const p of members) {
          const since = entry.awaySince[p.uid];
          if (!p.connected && since && now - since > this.opt.lobbyAwayMs) {
            const result = this.run(entry, (s, n) => E.leaveOps(s, { uid: p.uid, now: n }));
            this.userRoom.delete(p.uid);
            delete entry.awaySince[p.uid];
            if (result.deleteRoom) {
              this.rooms.delete(code);
              break;
            }
          }
        }
      }

      if (this.rooms.has(code) && !members.some((p) => this.live.has(p.uid)) && now - entry.lastActive > this.opt.idleRoomMs) {
        members.forEach((p) => this.userRoom.get(p.uid) === code && this.userRoom.delete(p.uid));
        this.rooms.delete(code);
      }
    }
  }
}
