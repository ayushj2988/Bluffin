export default function PixelButton({
  variant = 'primary',
  size = 'md',
  muted = false,
  busy = false,
  busyLabel = 'Working',
  disabled = false,
  className = '',
  onClick,
  type = 'button',
  children,
  ...rest
}) {
  const cls = ['btn', variant === 'alt' && 'alt', size === 'sm' && 'sm', muted && 'muted', className]
    .filter(Boolean)
    .join(' ');
  // busy keeps focus on the button (aria-disabled, not disabled) and swallows clicks.
  const blocked = disabled || busy;
  return (
    <button
      type={type}
      className={cls}
      disabled={disabled && !busy}
      aria-disabled={blocked || undefined}
      aria-busy={busy || undefined}
      onClick={blocked ? (e) => e.preventDefault() : onClick}
      {...rest}
    >
      {busy ? `${busyLabel}...` : children}
    </button>
  );
}
