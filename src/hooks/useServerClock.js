import { useEffect, useState } from 'react';
import { TIMINGS } from '../game/constants';
import { useRoom } from './useRoom';

/** Server-adjusted "now" in ms, ticking. For display only; the server decides when phases end. */
export function useServerClock(tickMs = TIMINGS.tickMs) {
  const { offset } = useRoom();
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    setNow(Date.now() + offset);
    const id = setInterval(() => setNow(Date.now() + offset), tickMs);
    return () => clearInterval(id);
  }, [offset, tickMs]);
  return now;
}

/** Milliseconds left until a server timestamp, never below zero. */
export function useCountdown(endsAt) {
  const now = useServerClock();
  return endsAt ? Math.max(0, endsAt - now) : 0;
}
