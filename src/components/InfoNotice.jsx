import { useEffect, useId, useState } from 'react';
import Notice from './Notice';
import PixelButton from './PixelButton';

// Small "i" button in the top corner. A gold pip shows until it has been opened once on this device.
const SEEN_KEY = 'imposter.voiceNoticeSeen';
const readSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
};
const writeSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* storage blocked: the pip just shows again next visit */
  }
};

export default function InfoNotice() {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(readSeen);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const toggle = () => {
    setOpen((o) => !o);
    if (!seen) {
      setSeen(true);
      writeSeen();
    }
  };

  return (
    <div className="infobar">
      <button type="button" className="infobtn" aria-expanded={open} aria-controls={panelId} aria-label="Notice about voice chat" onClick={toggle}>
        <svg viewBox="0 0 12 12" width="20" height="20" shapeRendering="crispEdges" aria-hidden="true">
          <rect x="5" y="1" width="2" height="2" fill="currentColor" />
          <rect x="5" y="4" width="2" height="7" fill="currentColor" />
        </svg>
        {!seen ? <span className="infodot" aria-hidden="true" /> : null}
      </button>
      {open ? (
        <div id={panelId} className="infopanel">
          <Notice
            tone="info"
            action={
              <PixelButton size="sm" variant="alt" onClick={() => setOpen(false)}>
                Close
              </PixelButton>
            }
          >
           Voice chat might not be available when a lot of people are playing. The game still works. If voice drops, just use your own voice call or app.
          </Notice>
        </div>
      ) : null}
    </div>
  );
}