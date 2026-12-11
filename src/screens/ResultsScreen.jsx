import { Notice, Panel, PixelButton, Sprite } from '../components';
import { getPlayer, tallyRows, topVoted, verdictFor } from '../game/selectors';
import { describeError } from '../services/errors';
import { useRoom } from '../hooks/useRoom';

export default function ResultsScreen() {
  const { room, players, uid, actions, busy, errors } = useRoom();
  const imposter = getPlayer(players, room.imposterUid);
  const rows = tallyRows(room, players);
  const out = topVoted(rows);
  const verdict = verdictFor(room);
  const error = errors.again ?? errors.leave;

  const detail = out
    ? `${out.name.toUpperCase()} GOT THE MOST VOTES`
    : rows[0]?.votes
      ? 'TIE FOR THE MOST VOTES. NOBODY IS OUT.'
      : 'NOBODY VOTED';

  return (
    <section className="screen wide" aria-labelledby="results-title">
      <h2 className="sr-only" id="results-title">
        Results
      </h2>
      <div className="lab">THE IMPOSTER WAS</div>
      {imposter ? <Sprite color={imposter.color} big /> : null}
      <div className="role imp">{imposter?.name ?? 'Unknown'}</div>
      <div className={`verdict ${verdict.tone}`}>{verdict.title}</div>
      <p className="lab center">{detail}</p>

      <div className="row">
        <Panel tone="dark" className="centered">
          <h3 className="field-label">SECRET WORD</h3>
          <div className="word small">{room.secretWord}</div>
        </Panel>
        <Panel tone="dark">
          <h3 className="field-label">VOTES</h3>
          <div>
            {rows.map(({ player, votes }) => (
              <div className="tally" key={player.uid}>
                <span className="nm">{player.name}</span>
                <div className="blocks" aria-hidden="true">
                  {Array.from({ length: votes }, (_, i) => (
                    <i key={i} />
                  ))}
                </div>
                <span className="n">{votes}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {error ? <Notice>{describeError(error)}</Notice> : null}

      <PixelButton onClick={actions.playAgain} busy={busy.again} busyLabel="Resetting">
        Play Again
      </PixelButton>
      <PixelButton variant="alt" size="sm" onClick={actions.leave} busy={busy.leave} busyLabel="Leaving">
        Leave Room
      </PixelButton>
      <span className="sr-only">{uid === room.imposterUid ? 'You were the imposter.' : ''}</span>
    </section>
  );
}
