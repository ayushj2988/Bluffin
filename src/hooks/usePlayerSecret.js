import { useEffect, useState } from 'react';
import { useRoom } from './useRoom';

/**
 * The caller's own secret doc: { role, word | hint, vote?, locked? }.
 * `round` is a dependency so a new round never shows the previous round's secret.
 */
export function usePlayerSecret(code, uid, round) {
  const { service } = useRoom();
  const [state, setState] = useState({ secret: null, loading: true, error: null });

  useEffect(() => {
    if (!code || !uid) return undefined;
    setState({ secret: null, loading: true, error: null });
    return service.subscribeSecret(code, uid, {
      onSecret: (secret) => setState({ secret, loading: false, error: null }),
      onError: (error) => setState({ secret: null, loading: false, error }),
    });
  }, [service, code, uid, round]);

  return state;
}
