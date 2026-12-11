import { LOW_TIME_MS } from '../game/constants';
import { formatClock } from '../game/selectors';

export default function Timer({ ms }) {
  const text = formatClock(ms);
  return (
    <div className={`timer${ms <= LOW_TIME_MS ? ' low' : ''}`} role="timer" aria-label={`${text} remaining`}>
      {text}
    </div>
  );
}
