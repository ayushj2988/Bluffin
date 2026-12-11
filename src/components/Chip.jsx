export default function Chip({ pressed = false, disabled = false, onClick, children, ...rest }) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} disabled={disabled} onClick={onClick} {...rest}>
      {children}
    </button>
  );
}
