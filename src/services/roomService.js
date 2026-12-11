// The single seam between the UI and the backend.
//
// Interface (identical for the mock and the WebSocket implementation):
//   subscribeSession(cb)                       -> unsubscribe   cb({ ready, uid, code|null, online, error? })
//   subscribeRoom(code, {onSnapshot, onError}) -> unsubscribe   onSnapshot({ room|null, players })
//   subscribeSecret(code, uid, {onSecret, onError}) -> unsubscribe  own secret only (role, word|hint, vote, locked)
//   syncClock()                                -> Promise<offsetMs>  add to Date.now() for server time
//   createRoom({ name })                       -> Promise<{ code }>
//   joinRoom({ code, name })                   -> Promise<{ code }>
//   leaveRoom(code)
//   updateSettings(code, { category, difficulty })     host only
//   setReady(code, ready)                      lobby toggle; in the role phase, "Continue"
//   startGame(code)                            host only
//   advancePhase(code, { phase, round, early }) idempotent; -> { advanced, reason? }
//   finishTurn(code, fromIndex)                suggested speaker is done; -> { advanced }
//   submitVote(code, { targetUid, lock })
//   playAgain(code)
//   getVoiceToken(code)                        -> { token, url }
// Every call rejects with a ServiceError (see services/errors.js).
// Timestamps handed to the UI are plain millisecond numbers, already in server time.
//
// The real server by default (dev and production). The mock (bots + dev bar) only with `npm run dev:mock`. The dynamic imports keep the mock (and its word bank) out of real builds.

const useMock = import.meta.env.VITE_USE_MOCK === 'true';

export const roomService = useMock
  ? (await import('../mocks/mockRoom')).createMockRoomService()
  : (await import('./socketRoomService')).createSocketRoomService();
