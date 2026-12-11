import { useEffect, useState } from 'react';
import { Notice, Panel, PixelButton, Sprite } from '../components';
import { ROLES } from '../game/constants';
import { waitingOnRole } from '../game/selectors';
import { describeError } from '../services/errors';
import { usePlayerSecret } from '../hooks/usePlayerSecret';
import { useRoom } from '../hooks/useRoom';

export default function RoleScreen() {
  const { room, code, uid, me, players, actions, busy, errors } = useRoom();
  const { secret, loading, error } = usePlayerSecret(code, uid, room.round);
  const [revealed, setRevealed] = useState(false);
  const [seen, setSeen] = useState(false);

  // Hide again if the tab loses focus, so a glance at someone else's screen shows nothing.
  useEffect(() => {
    const hide = () => document.hidden && setRevealed(false);
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  if (error) {
    return (
      <section className="screen">
        <Notice>Could not load your role. Check your connection and refresh.</Notice>
      </section>
    );
  }
  if (loading || !secret || !me) {
    return (
      <section className="screen">
        <Notice tone="info">Dealing roles...</Notice>
      </section>
    );
  }

  const imposter = secret.role === ROLES.IMPOSTER;
  const waiting = waitingOnRole(players);
  const toggle = () => {
    setRevealed((r) => !r);
    setSeen(true);
  };

  return (
    <section className="screen" aria-labelledby="role-title">
      <h2 className="sr-only" id="role-title">
        Your secret role
      </h2>
      <div className="lab">ONLY YOU CAN SEE THIS</div>

      <Panel as="button" type="button" className="role-card" onClick={toggle} aria-expanded={revealed}>
        <span className="reveal">
          <Sprite color={me.color} big />
          {revealed ? (
            <>
              <span className="lab">{me.name.toUpperCase()}, YOUR ROLE</span>
              {imposter ? (
                <>
                  <span className="role imp">Imposter</span>
                  <span className="lab">YOUR HINT</span>
                  <span className="hint">{secret.hint}</span>
                </>
              ) : (
                <>
                  <span className="role crew">Crew</span>
                  <span className="lab">THE SECRET WORD IS</span>
                  <span className="word">{secret.word}</span>
                </>
              )}
              <span className="lab">TAP TO HIDE</span>
            </>
          ) : (
            <>
              <span className="lab">{me.name.toUpperCase()}, TAP TO REVEAL YOUR ROLE</span>
              <span className="mask">? ? ?</span>
            </>
          )}
        </span>
      </Panel>

      {errors.ready ? <Notice>{describeError(errors.ready)}</Notice> : null}

      <PixelButton onClick={() => actions.setReady(true)} disabled={!seen || me.ready} busy={busy.ready} busyLabel="Saving">
        {me.ready ? 'Ready' : 'Continue'}
      </PixelButton>
      <p className="lab center" role="status">
        {!seen
          ? 'TAP THE CARD FIRST'
          : me.ready
            ? waiting > 0
              ? `WAITING FOR ${waiting} PLAYER${waiting === 1 ? '' : 'S'}`
              : 'STARTING'
            : 'DISCUSSION STARTS WHEN EVERYONE IS READY'}
      </p>
    </section>
  );
}
