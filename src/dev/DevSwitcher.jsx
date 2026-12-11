import { useEffect, useState } from 'react';
import { PHASES } from '../game/constants';
import { useRoom } from '../hooks/useRoom';
import { roomService } from '../services/roomService';
import { voiceService } from '../services/voiceService';

// Development builds only (App renders this behind import.meta.env.DEV). Works only with the mock service.
const SCREENS = [
  ['home', 'Home'],
  ['join', 'Join'],
  ['lobby', 'Lobby'],
  ['role', 'Role'],
  ['talk', 'Talk'],
  ['vote', 'Vote'],
  ['results', 'Results'],
];
const PHASE_TO_ID = { lobby: 'lobby', role: 'role', discussion: 'talk', voting: 'vote', results: 'results' };

export default function DevSwitcher({ view, onView }) {
  const { status, room } = useRoom();
  const [as, setAs] = useState('crew');
  const [outcome, setOutcome] = useState('crew');
  const [micDenied, setMicDenied] = useState(false);
  const dev = roomService.dev;

  useEffect(() => {
    document.documentElement.classList.add('has-devbar');
    return () => document.documentElement.classList.remove('has-devbar');
  }, []);

  if (!dev) return null;

  const current = status === 'in' ? PHASE_TO_ID[room.phase] : view.name;

  const go = (id) => {
    if (id === 'home' || id === 'join') {
      dev.reset();
      onView({ name: id, mode: 'create' });
    } else dev.jump(id, { as, outcome });
  };

  return (
    <nav className="devbar" aria-label="Dev screen switcher">
      <div className="group">
        {SCREENS.map(([id, label]) => (
          <button key={id} type="button" aria-current={current === id} onClick={() => go(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="group tools">
        {status === 'in' && room.phase === PHASES.ROLE
          ? ['crew', 'imposter'].map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={as === r}
                onClick={() => {
                  setAs(r);
                  dev.setRole(r);
                }}
              >
                View {r}
              </button>
            ))
          : null}
        {status === 'in' && room.phase === PHASES.RESULTS
          ? ['crew', 'imposter'].map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={outcome === r}
                onClick={() => {
                  setOutcome(r);
                  dev.jump('results', { outcome: r });
                }}
              >
                {r} wins
              </button>
            ))
          : null}
        <button type="button" onClick={() => dev.addBot()}>
          +Bot
        </button>
        <button type="button" onClick={() => dev.removeBot()}>
          -Bot
        </button>
        <button type="button" onClick={() => dev.toggleAway()}>
          Away
        </button>
        <button type="button" onClick={() => dev.skipTimer()}>
          Skip timer
        </button>
        <button type="button" onClick={() => dev.failNext()}>
          Fail next call
        </button>
        <button
          type="button"
          aria-pressed={micDenied}
          onClick={() => {
            voiceService.dev?.setMicDenied(!micDenied);
            setMicDenied(!micDenied);
          }}
        >
          Mic denied
        </button>
      </div>
    </nav>
  );
}
