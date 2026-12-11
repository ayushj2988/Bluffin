import { useState } from 'react';
import { Chip, CodeDisplay, Notice, Panel, PixelButton, PlayerRow } from '../components';
import { CATEGORIES, DIFFICULTIES, LIMITS } from '../game/constants';
import { byJoinOrder, canStart } from '../game/selectors';
import { describeError } from '../services/errors';
import { useRoom } from '../hooks/useRoom';

function tagFor(player, room) {
  if (player.uid === room.hostUid) return { label: 'HOST', tone: 'gold' };
  if (!player.connected) return { label: 'AWAY', tone: 'no' };
  return player.ready ? { label: 'READY', tone: 'ok' } : { label: 'WAITING', tone: 'no' };
}

export default function LobbyScreen() {
  const { room, players, uid, me, isHost, actions, busy, errors } = useRoom();
  const [pending, setPending] = useState({}); // optimistic chip state while the call is in flight
  const category = pending.category ?? room.category;
  const difficulty = pending.difficulty ?? room.difficulty;
  const start = canStart(room, players, uid);

  async function pick(patch) {
    if (!isHost) return;
    setPending((p) => ({ ...p, ...patch }));
    await actions.updateSettings(patch);
    setPending((p) => {
      const next = { ...p };
      Object.keys(patch).forEach((k) => delete next[k]);
      return next;
    });
  }

  const error = ['start', 'ready', 'settings', 'leave'].map((k) => errors[k]).find(Boolean);

  return (
    <section className="screen wide" aria-labelledby="lobby-title">
      <h2 className="sr-only" id="lobby-title">
        Lobby
      </h2>
      <div className="lab">ROOM CODE</div>
      <CodeDisplay code={room.code} />

      <div className="row">
        <Panel tone="dark">
          <h3 className="field-label">
            PLAYERS ({players.length} OF {LIMITS.maxPlayers})
          </h3>
          <ul className="plist" aria-live="polite">
            {byJoinOrder(players).map((p) => (
              <PlayerRow key={p.uid} player={p} isYou={p.uid === uid} tag={tagFor(p, room)} away={!p.connected} />
            ))}
          </ul>
        </Panel>

        <Panel>
          <h3 className="field-label">CATEGORY</h3>
          <div className="chips" role="group" aria-label="Category">
            {CATEGORIES.map((c) => (
              <Chip key={c} pressed={category === c} disabled={!isHost} onClick={() => pick({ category: c })}>
                {c}
              </Chip>
            ))}
          </div>
          <h3 className="field-label" style={{ marginTop: 18 }}>
            DIFFICULTY
          </h3>
          <div className="seg" role="group" aria-label="Difficulty">
            {DIFFICULTIES.map((d) => (
              <Chip key={d} pressed={difficulty === d} disabled={!isHost} onClick={() => pick({ difficulty: d })}>
                {d}
              </Chip>
            ))}
          </div>
          {!isHost ? (
            <p className="lab" style={{ marginTop: 14 }}>
              THE HOST PICKS THESE
            </p>
          ) : null}
        </Panel>
      </div>

      {error ? <Notice>{describeError(error)}</Notice> : null}

      <div className="lobby-actions">
        {isHost ? (
          <>
            <PixelButton onClick={actions.start} busy={busy.start} busyLabel="Starting" disabled={!start.ok}>
              Start Game
            </PixelButton>
            {!start.ok ? <p className="lab">{start.reason.toUpperCase()}</p> : null}
          </>
        ) : (
          <>
            <PixelButton variant={me?.ready ? 'alt' : 'primary'} onClick={() => actions.setReady(!me?.ready)} busy={busy.ready} busyLabel="Saving">
              {me?.ready ? 'Not Ready' : "I'm Ready"}
            </PixelButton>
            <p className="lab">WAITING FOR THE HOST TO START</p>
          </>
        )}
        <div className="sub">
          <PixelButton variant="alt" size="sm" onClick={actions.leave} busy={busy.leave} busyLabel="Leaving">
            Leave Room
          </PixelButton>
        </div>
      </div>
    </section>
  );
}
