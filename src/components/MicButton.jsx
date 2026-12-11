import PixelButton from './PixelButton';
import Notice from './Notice';

/**
 * Mic control. status: 'idle' | 'connecting' | 'connected' | 'denied' | 'error'.
 * Renders the mute toggle, and a clear message with a retry button when the mic is unavailable.
 */
export default function MicButton({ status, muted, onToggle, onRetry }) {
  const retry = (
    <PixelButton size="sm" variant="alt" onClick={onRetry}>
      Retry
    </PixelButton>
  );
  return (
    <div className={`micctl${status === 'denied' || status === 'error' ? ' wide' : ''}`}>
      {status === 'denied' ? (
        <Notice action={retry}>Microphone blocked. Allow mic access in your browser, then retry. You can still listen and vote.</Notice>
      ) : status === 'error' ? (
        <Notice action={retry}>Voice chat could not connect. You can still vote.</Notice>
      ) : (
        <PixelButton size="sm" muted={status === 'connected' && muted} disabled={status !== 'connected'} onClick={onToggle} aria-pressed={status === 'connected' ? !muted : undefined}>
          {status === 'connected' ? (muted ? 'Mic Muted' : 'Mic On') : 'Connecting Mic'}
        </PixelButton>
      )}
    </div>
  );
}
