import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { roomService } from '../services/roomService';
import { getPlayer, isHost as isHostOf } from '../game/selectors';

const RoomContext = createContext(null);

const EMPTY = { room: null, players: [] };

/**
 * Owns the connection to the room service: session (uid + current room code), live room and players,
 * server clock offset, per-call busy/error state, and the idempotent "countdown hit zero" advance.
 * Screens get everything through useRoom(); they never import a service.
 */
export function RoomProvider({ service = roomService, children }) {
  const [session, setSession] = useState({ ready: false, uid: null, code: null, online: true });
  const [snap, setSnap] = useState(EMPTY);
  const [roomError, setRoomError] = useState(null);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState({});
  const [errors, setErrors] = useState({});

  const offsetRef = useRef(0);
  const roomRef = useRef(null);
  const codeRef = useRef(null);
  roomRef.current = snap.room;
  codeRef.current = session.code;

  useEffect(() => service.subscribeSession(setSession), [service]);

  // Server clock offset, used for display only. Resynced when the room changes and every minute.
  useEffect(() => {
    let alive = true;
    const sync = () =>
      service
        .syncClock()
        .then((o) => {
          if (!alive) return;
          offsetRef.current = o;
          setOffset(o);
        })
        .catch(() => {});
    sync();
    const id = setInterval(sync, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [service, session.code]);

  // Live room + players for the current code (refresh restores the session, then this resubscribes).
  useEffect(() => {
    setSnap(EMPTY);
    setRoomError(null);
    if (!session.code) return undefined;
    return service.subscribeRoom(session.code, {
      onSnapshot: (s) => {
        setRoomError(null);
        setSnap(s);
      },
      onError: setRoomError,
    });
  }, [service, session.code]);

  // When the countdown reaches zero, any client may call advancePhase. The server only advances if its own
  // clock agrees, so this is safe to run on every client at once. Jitter spreads the calls out.
  const room = snap.room;
  const phase = room?.phase;
  const round = room?.round;
  const phaseEndsAt = room?.phaseEndsAt;
  const code = room?.code;
  useEffect(() => {
    if (!code || !phaseEndsAt) return undefined;
    let cancelled = false;
    let timer;
    let attempts = 0;
    const attempt = async () => {
      if (cancelled) return;
      const wait = phaseEndsAt - (Date.now() + offsetRef.current);
      if (wait > 0) {
        timer = setTimeout(attempt, wait + Math.random() * 400);
        return;
      }
      try {
        const res = await service.advancePhase(code, { phase, round });
        if (!res?.advanced && !cancelled && attempts++ < 8) timer = setTimeout(attempt, 1000 + Math.random() * 500);
      } catch {
        if (!cancelled && attempts++ < 8) timer = setTimeout(attempt, 1500);
      }
    };
    attempt();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [service, code, phase, round, phaseEndsAt]);

  // Every network call goes through run(): busy flag, captured error, never an unhandled rejection.
  const run = useCallback(async (key, fn) => {
    setBusy((b) => ({ ...b, [key]: true }));
    setErrors((e) => ({ ...e, [key]: null }));
    try {
      return { ok: true, value: await fn() };
    } catch (error) {
      setErrors((e) => ({ ...e, [key]: error }));
      return { ok: false, error };
    } finally {
      setBusy((b) => ({ ...b, [key]: false }));
    }
  }, []);

  const clearError = useCallback((key) => setErrors((e) => (e[key] ? { ...e, [key]: null } : e)), []);

  const actions = useMemo(
    () => ({
      create: ({ name }) => run('create', () => service.createRoom({ name })),
      join: ({ code: c, name }) => run('join', () => service.joinRoom({ code: c, name })),
      leave: () => run('leave', () => service.leaveRoom(codeRef.current)),
      updateSettings: (patch) => run('settings', () => service.updateSettings(codeRef.current, patch)),
      setReady: (ready) => run('ready', () => service.setReady(codeRef.current, ready)),
      start: () => run('start', () => service.startGame(codeRef.current)),
      advance: ({ early = false } = {}) =>
        run('advance', () => service.advancePhase(codeRef.current, { phase: roomRef.current.phase, round: roomRef.current.round, early })),
      finishTurn: (fromIndex) => run('turn', () => service.finishTurn(codeRef.current, fromIndex)),
      vote: ({ targetUid, lock }) => run(lock ? 'lock' : 'vote', () => service.submitVote(codeRef.current, { targetUid, lock })),
      playAgain: () => run('again', () => service.playAgain(codeRef.current)),
    }),
    [service, run],
  );

  const failure = session.error ?? roomError;
  const status = !session.ready ? 'booting' : session.error ? 'error' : !session.code ? 'out' : roomError ? 'error' : !snap.room ? 'joining' : 'in';

  const value = useMemo(
    () => ({
      service,
      status,
      uid: session.uid,
      code: session.code,
      room: snap.room,
      players: snap.players,
      me: getPlayer(snap.players, session.uid),
      isHost: isHostOf(snap.room, session.uid),
      roomError: failure,
      online: session.online !== false,
      offset,
      busy,
      errors,
      clearError,
      actions,
    }),
    [service, status, session, snap, failure, offset, busy, errors, clearError, actions],
  );

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export function useRoom() {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRoom must be used inside <RoomProvider>');
  return ctx;
}
