// Animated speaking bars. Decorative; the row carries the accessible state.
export default function Eq({ active = false }) {
  return (
    <div className={`eq${active ? '' : ' off'}`} aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}
