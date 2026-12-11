export default function CodeDisplay({ code = '' }) {
  return (
    <div className="code" role="img" aria-label={`Room code ${[...code].join(' ')}`}>
      {[...code].map((ch, i) => (
        <b key={i} aria-hidden="true">
          {ch}
        </b>
      ))}
    </div>
  );
}
