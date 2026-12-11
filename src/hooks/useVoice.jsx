import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { voiceService } from '../services/voiceService';
import { PHASES } from '../game/constants';
import { useRoom } from './useRoom';

const VoiceContext = createContext(null);

/**
 * One voice connection per game room, open through Discussion and Voting, closed otherwise.
 * Mounted once at the app level so moving from Discussion to Voting does not reconnect.
 */
export function VoiceProvider({ voice = voiceService, children }) {
  const { service, code, uid, room, players } = useRoom();
  const [state, setState] = useState(() => voice.getState());
  const [tokenError, setTokenError] = useState(false);
  const attemptRef = useRef(0);
  const playersRef = useRef(players);
  playersRef.current = players;

  useEffect(() => voice.subscribe(setState), [voice]);

  const open = !!code && (room?.phase === PHASES.DISCUSSION || room?.phase === PHASES.VOTING);

  const connect = useCallback(async () => {
    const attempt = ++attemptRef.current;
    setTokenError(false);
    try {
      const creds = await service.getVoiceToken(code);
      if (attempt !== attemptRef.current) return;
      await voice.connect({ ...creds, uid, roster: () => playersRef.current.map((p) => p.uid) });
    } catch {
      if (attempt === attemptRef.current) setTokenError(true);
    }
  }, [service, voice, code, uid]);

  useEffect(() => {
    if (!open) return undefined;
    connect();
    return () => {
      attemptRef.current++;
      voice.disconnect();
    };
  }, [open, connect, voice]);

  const value = useMemo(
    () => ({
      open,
      status: tokenError ? 'error' : state.status,
      muted: state.muted,
      speaking: new Set(state.speakers),
      toggleMute: () => voice.setMuted(!state.muted),
      retry: connect,
    }),
    [open, tokenError, state, voice, connect],
  );

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>;
}

export function useVoice() {
  const ctx = useContext(VoiceContext);
  if (!ctx) throw new Error('useVoice must be used inside <VoiceProvider>');
  return ctx;
}
