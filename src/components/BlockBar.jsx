import { BAR_SEGMENTS } from '../game/constants';

// Decorative; the Timer carries the accessible value.
export default function BlockBar({ on, total = BAR_SEGMENTS }) {
  return (
    <div className="bar" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < on ? '' : 'off'} />
      ))}
    </div>
  );
}
