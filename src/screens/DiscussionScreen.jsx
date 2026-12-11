import { useState } from 'react';
import { BlockBar, MicButton, Notice, Panel, PixelButton, PlayerRow, Sprite, Timer } from '../components';
import { TIMINGS } from '../game/constants';
import { blocksOn, getPlayer, speakingRows } from '../game/selectors';
import { describeError } from '../services/errors';
import { useRoom } from '../hooks/useRoom';
import { useServerClock } from '../hooks/useServerClock';
import { useVoice } from '../hooks/useVoice';

const STATE_TAG = {
  current: { label: 'SPEAKING', tone: 'gold' },
  done: { label: 'DONE', tone: 'ok' },
  next: { label: 'NEXT', tone: 'no' },
};

export default function DiscussionScreen() {
  const { room, players, uid, isHost, actions, busy, errors } = useRoom();
  const voice = useVoice();
  const now = useServerClock();
  const [confirming, setConfirming] = useState(false);

  const remaining = Math.max(0, room.phaseEndsAt - now);
  const { rows, turn } = speakingRows(room, players, now);
  const speaker = turn.finished ? null : getPlayer(players, turn.uid);
  const mine = speaker?.uid === uid;
  const error = errors.turn ?? errors.advance;

  async function endEarly() {
    const res = await actions.advance({ early: true });
    if (!res.ok) setConfirming(false);
  }

  return (
    <section className="screen wide" aria-labelledby="talk-title">
      <h2 className="sr-only" id="talk-title">
        Discussion
      </h2>
      <Timer ms={remaining} />
      <BlockBar on={blocksOn(remaining, TIMINGS.discussionMs)} />

      <div className="now" aria-live="polite">
        {speaker ? <Sprite color={speaker.color} /> : null}
        <div className="body">
          <div className="lab">{speaker ? 'SUGGESTED SPEAKER' : 'EVERYONE HAS HAD A TURN'}</div>
          <div className="nm">{speaker ? speaker.name : 'Open floor'}</div>
        </div>
        {mine ? (
          <PixelButton size="sm" variant="alt" onClick={() => actions.finishTurn(turn.index)} busy={busy.turn} busyLabel="Saving">
            I'm Done
          </PixelButton>
        ) : null}
      </div>

      <Panel tone="dark">
        <h3 className="field-label">SPEAKING ORDER (SUGGESTED)</h3>
        <ul className="plist">
          {rows.map(({ player, state }) => (
            <PlayerRow
              key={player.uid}
              player={player}
              isYou={player.uid === uid}
              state={state}
              tag={player.connected ? STATE_TAG[state] : { label: 'AWAY', tone: 'no' }}
              showEq
              speaking={voice.speaking.has(player.uid)}
              away={!player.connected}
            />
          ))}
        </ul>
      </Panel>

      {error ? <Notice>{describeError(error)}</Notice> : null}

      <div className="micbar">
        <MicButton status={voice.status} muted={voice.muted} onToggle={voice.toggleMute} onRetry={voice.retry} />
        {isHost && !confirming ? (
          <PixelButton size="sm" variant="alt" onClick={() => setConfirming(true)}>
            Go to Vote
          </PixelButton>
        ) : null}
      </div>

      {confirming ? (
        <Panel tone="dark" className="confirm" role="alertdialog" aria-labelledby="confirm-text">
          <p id="confirm-text">End the discussion now and start voting for everyone?</p>
          <div className="actions">
            <PixelButton size="sm" onClick={endEarly} busy={busy.advance} busyLabel="Starting vote">
              Yes, Go to Vote
            </PixelButton>
            <PixelButton size="sm" variant="alt" onClick={() => setConfirming(false)} autoFocus>
              Keep Talking
            </PixelButton>
          </div>
        </Panel>
      ) : null}
    </section>
  );
}
