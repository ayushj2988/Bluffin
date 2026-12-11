// IMPOSTER server: one Node process that serves the built React app and runs every game over WebSockets.
//   npm run build && npm start
// State lives in memory. Voice tokens come from LiveKit if LIVEKIT_* variables are set (optional).

import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { GameServer } from './game.js';
import { createVoice } from './voice.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, '..', 'dist');

const UID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const HELLO_TIMEOUT_MS = Number(process.env.HELLO_TIMEOUT_MS) || 5_000;
const PING_MS = 20_000;
const BUCKET = { burst: 20, perSecond: 10 };

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' ws: wss: https:", // https: is for LiveKit's signalling endpoint
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

export function createApp({ voice = createVoice(), game: gameOpts = {}, dist = DIST } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
    next();
  });

  app.get('/healthz', (req, res) => res.type('text').send('ok'));

  // Hashed build assets can be cached forever; index.html must always be fresh.
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!ws$|assets\/).*/, (req, res, next) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(dist, 'index.html'), (err) => err && next());
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

  const sockets = new Map(); // uid -> Set<WebSocket>
  const identities = new Map(); // uid -> token. First hello claims a uid; later hellos must present the same token.

  const game = new GameServer({
    voice,
    ...gameOpts,
    send(uid, msg) {
      const set = sockets.get(uid);
      if (!set) return;
      const text = JSON.stringify(msg);
      for (const ws of set) if (ws.readyState === 1) ws.send(text);
    },
  });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/ws') return socket.destroy();
    const origin = req.headers.origin;
    if (origin) {
      let ok = false;
      try {
        ok = new URL(origin).host === req.headers.host;
      } catch {
        /* bad origin */
      }
      if (!ok) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        return socket.destroy();
      }
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws) => {
    let uid = null;
    let tokens = BUCKET.burst;
    let last = Date.now();
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));

    const reply = (msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
    const helloTimer = setTimeout(() => !uid && ws.close(4000, 'hello timeout'), HELLO_TIMEOUT_MS);

    ws.on('message', async (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      const now = Date.now();
      tokens = Math.min(BUCKET.burst, tokens + ((now - last) / 1000) * BUCKET.perSecond);
      last = now;
      if (tokens < 1) {
        if (msg.type === 'call') reply({ type: 'res', id: msg.id, ok: false, code: 'rate-limited' });
        return;
      }
      tokens -= 1;

      if (!uid) {
        if (msg.type !== 'hello') return;
        const { uid: u, token } = msg;
        if (typeof u !== 'string' || !UID_RE.test(u) || typeof token !== 'string' || token.length < 16 || token.length > 128) {
          return reply({ type: 'hello_err', code: 'auth-failed' });
        }
        const known = identities.get(u);
        if (known && known !== token) return reply({ type: 'hello_err', code: 'auth-failed' });
        if (!known) identities.set(u, token);
        uid = u;
        clearTimeout(helloTimer);
        if (!sockets.has(uid)) sockets.set(uid, new Set());
        sockets.get(uid).add(ws);
        reply({ type: 'hello_ok', serverNow: Date.now() });
        const { code } = game.connect(uid);
        reply({ type: 'session', code });
        return;
      }

      if (msg.type === 'call' && typeof msg.name === 'string' && msg.id != null) {
        const res = await game.call(uid, msg.name, msg.data);
        reply({ type: 'res', id: msg.id, ...res });
      }
    });

    ws.on('close', () => {
      clearTimeout(helloTimer);
      if (!uid) return;
      const set = sockets.get(uid);
      set?.delete(ws);
      if (set && set.size === 0) {
        sockets.delete(uid);
        game.disconnect(uid);
        // Forget identities nobody is using (not in any room) so the map cannot grow without bound.
        if (!game.userRoom.has(uid)) identities.delete(uid);
      }
    });
    ws.on('error', () => {});
  });

  const pinger = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, PING_MS);
  pinger.unref();

  // Forget identities that are not connected and not in a room, so the map cannot grow without bound.
  const sweeper = setInterval(() => {
    for (const uid of identities.keys()) if (!sockets.has(uid) && !game.userRoom.has(uid)) identities.delete(uid);
  }, 60_000);
  sweeper.unref();

  return {
    app,
    server,
    game,
    wss,
    listen(port = Number(process.env.PORT) || 3001, host = '0.0.0.0') {
      game.start();
      return new Promise((resolve) => server.listen(port, host, () => resolve(server.address().port)));
    },
    async close() {
      clearInterval(pinger);
      clearInterval(sweeper);
      game.stop();
      for (const ws of wss.clients) ws.terminate();
      await new Promise((r) => server.close(r));
    },
  };
}

// Run directly: node server/index.js
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = createApp();
  s.listen().then((port) => {
    console.log(`IMPOSTER listening on :${port}  (voice ${s.game.voice ? 'on' : 'off: LIVEKIT_* not set'})`);
  });
  const shutdown = () => s.close().finally(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
