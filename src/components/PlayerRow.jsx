import Sprite from './Sprite';
import Eq from './Eq';
import Tag from './Tag';

/**
 * One row in a player list. Pure presentation.
 * state: 'current' | 'done' | undefined. tag: { label, tone }. speaking: bool (voice activity).
 */
export default function PlayerRow({ player, isYou = false, state, tag, speaking, showEq = false, away = false }) {
  const cls = ['prow', state === 'current' && 'cur', state === 'done' && 'done', away && 'away'].filter(Boolean).join(' ');
  return (
    <li className={cls} aria-current={state === 'current' ? 'true' : undefined}>
      <Sprite color={player.color} />
      <span className="nm">
        {player.name}
        {isYou ? <span className="you">YOU</span> : null}
      </span>
      {showEq ? <Eq active={!!speaking} /> : null}
      {speaking ? <span className="sr-only">speaking</span> : null}
      {tag ? <Tag tone={tag.tone}>{tag.label}</Tag> : null}
    </li>
  );
}
