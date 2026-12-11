import Sprite from './Sprite';
import Eq from './Eq';

export default function PlayerCard({ player, selected = false, isYou = false, disabled = false, speaking = false, onSelect }) {
  return (
    <button
      type="button"
      className="pcard"
      aria-pressed={selected}
      disabled={disabled}
      onClick={() => onSelect?.(player.uid)}
      aria-label={isYou ? `${player.name} (you, cannot vote for yourself)` : player.name}
    >
      {speaking ? <Eq active /> : null}
      <Sprite color={player.color} />
      <span className="nm">{player.name}</span>
      {isYou ? <span className="lab">YOU</span> : null}
    </button>
  );
}
