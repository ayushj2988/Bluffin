import { useEffect, useState } from 'react';
import { BlockBar, MicButton, Notice, Panel, PixelButton, PlayerCard, Timer } from '../components';
import { TIMINGS } from '../game/constants';
import { blocksOn, byJoinOrder, voteProgress } from '../game/selectors';
import { describeError } from '../services/errors';
import { usePlayerSecret } from '../hooks/usePlayerSecret';
import { useRoom } from '../hooks/useRoom';
import { useServerClock } from '../hooks/useServerClock';
import { useVoice } from '../hooks/useVoice';

export default function VotingScreen() {
  const { room, code, uid, players, actions, busy, errors } = useRoom();
  const { secret } = usePlayerSecret(code, uid, room.round);
  const voice = useVoice();
  const now = useServerClock();
  const [pending, setPending] = useState(null); // optimistic selection while the call is in flight

  const remaining = Math.max(0, room.phaseEndsAt - now);
  const locked = !!secret?.locked;
  const selected = pending ?? secret?.vote ?? null;
  const { voted, total } = voteProgress(players);
  const error = errors.vote ?? errors.lock;

  useEffect(() => {
    if (pending && secret?.vote === pending) setPending(null);
  }, [secret, pending]);

  async function choose(targetUid) {
    if (locked) return;
    setPending(targetUid);
    const res = await actions.vote({ targetUid, lock: false });
    if (!res.ok) setPending(null);
  }

  return (
    <section className="screen wide" aria-labelledby="vote-title">
      <h2 id="vote-title">Who is the imposter?</h2>
      <Timer ms={remaining} />
      <BlockBar on={blocksOn(remaining, TIMINGS.votingMs)} />

      <div className="pgrid" role="group" aria-label="Choose who to vote for">
        {byJoinOrder(players).map((p) => (
          <PlayerCard
            key={p.uid}
            player={p}
            isYou={p.uid === uid}
            selected={selected === p.uid}
            disabled={p.uid === uid || locked}
            speaking={voice.speaking.has(p.uid)}
            onSelect={choose}
          />
        ))}
      </div>

      <Panel tone="dark" className="progress">
        <div className="lab" aria-live="polite">
          {voted} OF {total} HAVE VOTED
        </div>
        <div className="dots" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <i key={i} className={i < voted ? '' : 'off'} />
          ))}
        </div>
      </Panel>

      {error ? <Notice>{describeError(error)}</Notice> : null}

      <PixelButton onClick={() => actions.vote({ targetUid: selected, lock: true })} disabled={!selected || locked} busy={busy.lock} busyLabel="Locking">
        {locked ? 'Vote Locked' : 'Lock In Vote'}
      </PixelButton>
      <p className="lab center">{locked ? 'WAITING FOR THE OTHERS' : 'YOU CAN CHANGE YOUR VOTE UNTIL YOU LOCK IN'}</p>

      <MicButton status={voice.status} muted={voice.muted} onToggle={voice.toggleMute} onRetry={voice.retry} />
    </section>
  );
}
