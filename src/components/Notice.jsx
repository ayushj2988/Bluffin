// tone: 'error' (announced immediately) | 'info' (polite)
export default function Notice({ tone = 'error', action, children }) {
  return (
    <div className={`notice${tone === 'info' ? ' info' : ''}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span className="msg">{children}</span>
      {action}
    </div>
  );
}
