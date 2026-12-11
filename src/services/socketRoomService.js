// The real room service: talks to the IMPOSTER server over one WebSocket. Same interface as the mock
// (see roomService.js), so no screen or hook knows which one it is using.

import { createConnection } from './connection';

export function createSocketRoomService(options) {
  const conn = createConnection(options);

  // Timestamps are handed to the UI as plain numbers already in server time (the server writes them), so nothing to convert.
  return {
    subscribeSession: (cb) => conn.subscribeSession(cb),

    subscribeRoom(code, { onSnapshot }) {
      return conn.subscribeState(({ room, players }) => {
        if (room && room.code === code) onSnapshot({ room, players });
      });
    },

    subscribeSecret(code, uid, { onSecret }) {
      return conn.subscribeState(({ room, secret }) => {
        if (room && room.code === code) onSecret(secret);
      });
    },

    async syncClock() {
      const t0 = Date.now();
      try {
        const { serverNow } = await conn.call('time');
        return serverNow - (t0 + Date.now()) / 2;
      } catch {
        return conn.getOffset();
      }
    },

    createRoom: ({ name }) => conn.call('createRoom', { name }),
    joinRoom: ({ code, name }) => conn.call('joinRoom', { code, name }),
    async leaveRoom(code) {
      if (!code) return { ok: true };
      return conn.call('leaveRoom', { code });
    },
    updateSettings: (code, { category, difficulty }) => conn.call('updateSettings', { code, category, difficulty }),
    setReady: (code, ready) => conn.call('setReady', { code, ready }),
    startGame: (code) => conn.call('startGame', { code }),
    advancePhase: (code, { phase, round, early }) => conn.call('advancePhase', { code, phase, round, early: !!early }),
    finishTurn: (code, fromIndex) => conn.call('finishTurn', { code, fromIndex }),
    submitVote: (code, { targetUid, lock }) => conn.call('submitVote', { code, targetUid, lock: !!lock }),
    playAgain: (code) => conn.call('playAgain', { code }),
    getVoiceToken: (code) => conn.call('getVoiceToken', { code }),
    close: () => conn.close(),
  };
}
