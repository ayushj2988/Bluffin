// One WebSocket to the game server, with identity, reconnect and request/response calls.
// It caches the last state the server pushed so a reconnect (or a late subscriber) never starts from nothing.
//
// Server -> client: hello_ok {serverNow} | hello_err {code} | session {code|null} | state {room, players, secret}
//                   | gone {} | res {id, ok, result|code}
// Client -> server: hello {uid, token} | call {id, name, data}

import { ServiceError } from './errors';

const IDENTITY_KEY = 'imposter.identity';
const INITIAL_TIMEOUT_MS = 10_000; // not connected after this long -> show a network error (still retrying)
const CALL_TIMEOUT_MS = 10_000;
const OPEN_WAIT_MS = 6_000;

function randomHex(bytes) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

// sessionStorage: one identity per tab, kept across refresh, so two tabs are two players.
function loadIdentity(storage) {
  try {
    const raw = storage?.getItem(IDENTITY_KEY);
    if (raw) {
      const { uid, token } = JSON.parse(raw);
      if (typeof uid === 'string' && typeof token === 'string') return { uid, token };
    }
  } catch {
    /* storage blocked */
  }
  return newIdentity(storage);
}

function newIdentity(storage) {
  const id = { uid: randomHex(10), token: randomHex(16) };
  try {
    storage?.setItem(IDENTITY_KEY, JSON.stringify(id));
  } catch {
    /* in-memory only */
  }
  return id;
}

function defaultUrl() {
  const { protocol, host } = window.location;
  return `${protocol === 'https:' ? 'wss:' : 'ws:'}//${host}/ws`;
}

export function createConnection({ url = defaultUrl(), storage = globalThis.sessionStorage, WS = globalThis.WebSocket } = {}) {
  let identity = loadIdentity(storage);
  let ws = null;
  let open = false;
  let ready = false; // the server has told us whether we are in a room
  let everOpened = false;
  let error = null;
  let code = null;
  let offset = 0;
  let cache = { room: null, players: [], secret: null };
  let nextId = 1;
  let retry = 0;
  let stopped = false;
  let reconnectTimer;
  let initialTimer;

  const pending = new Map(); // id -> { resolve, reject, timer }
  const openWaiters = new Set();
  const sessionSubs = new Set();
  const stateSubs = new Set();

  const sessionView = () => ({ ready, uid: identity.uid, code, online: open, ...(error ? { error } : {}) });
  const emitSession = () => sessionSubs.forEach((cb) => cb(sessionView()));
  const emitState = () => stateSubs.forEach((cb) => cb(cache));

  function failPending() {
    for (const [, p] of pending) {
      clearTimeout(p.timer);
      p.reject(new ServiceError('network'));
    }
    pending.clear();
  }

  function connect() {
    if (stopped) return;
    ws = new WS(url);
    const mine = ws;

    mine.onopen = () => {
      if (mine !== ws) return;
      mine.send(JSON.stringify({ type: 'hello', uid: identity.uid, token: identity.token }));
    };

    mine.onmessage = (ev) => {
      if (mine !== ws) return;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      switch (msg.type) {
        case 'hello_ok':
          open = true;
          everOpened = true;
          retry = 0;
          error = null;
          clearTimeout(initialTimer);
          offset = msg.serverNow - Date.now();
          openWaiters.forEach((w) => w());
          openWaiters.clear();
          emitSession();
          break;
        case 'hello_err':
          // This identity is not accepted (someone else holds it). Start over with a fresh one.
          identity = newIdentity(storage);
          mine.close();
          break;
        case 'session':
          ready = true;
          if (!msg.code) {
            code = null;
            cache = { room: null, players: [], secret: null };
            emitState();
          }
          emitSession();
          break;
        case 'state': {
          const first = code !== msg.room.code;
          cache = { room: msg.room, players: msg.players, secret: msg.secret ?? null };
          code = msg.room.code;
          ready = true;
          if (first) emitSession();
          emitState();
          break;
        }
        case 'gone':
          code = null;
          cache = { room: null, players: [], secret: null };
          emitSession();
          emitState();
          break;
        case 'res': {
          const p = pending.get(msg.id);
          if (!p) break;
          pending.delete(msg.id);
          clearTimeout(p.timer);
          if (msg.ok) p.resolve(msg.result);
          else p.reject(new ServiceError(msg.code ?? 'network'));
          break;
        }
        default:
      }
    };

    mine.onclose = () => {
      if (mine !== ws) return;
      ws = null;
      const wasOpen = open;
      open = false;
      failPending();
      if (wasOpen) emitSession();
      if (stopped) return;
      const wait = Math.min(5000, 400 * 2 ** retry++) * (0.75 + Math.random() * 0.5);
      reconnectTimer = setTimeout(connect, wait);
    };
    mine.onerror = () => {};
  }

  function waitOpen() {
    if (open) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const done = () => {
        clearTimeout(t);
        resolve();
      };
      const t = setTimeout(() => {
        openWaiters.delete(done);
        reject(new ServiceError('network'));
      }, OPEN_WAIT_MS);
      openWaiters.add(done);
    });
  }

  async function call(name, data = {}) {
    await waitOpen();
    return new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new ServiceError('network'));
      }, CALL_TIMEOUT_MS);
      pending.set(id, { resolve, reject, timer });
      try {
        ws.send(JSON.stringify({ type: 'call', id, name, data }));
      } catch {
        pending.delete(id);
        clearTimeout(timer);
        reject(new ServiceError('network'));
      }
    });
  }

  // Not connected shortly after load: say so (the retries carry on in the background).
  initialTimer = setTimeout(() => {
    if (!everOpened) {
      error = new ServiceError('network');
      ready = true;
      emitSession();
    }
  }, INITIAL_TIMEOUT_MS);
  connect();

  return {
    call,
    getOffset: () => offset,
    subscribeSession(cb) {
      sessionSubs.add(cb);
      cb(sessionView());
      return () => sessionSubs.delete(cb);
    },
    subscribeState(cb) {
      stateSubs.add(cb);
      cb(cache);
      return () => stateSubs.delete(cb);
    },
    close() {
      stopped = true;
      clearTimeout(reconnectTimer);
      clearTimeout(initialTimer);
      failPending();
      ws?.close();
    },
  };
}
