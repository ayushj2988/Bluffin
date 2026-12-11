// Small pixel label. tone: 'gold' (default) | 'ok' | 'no'
export default function Tag({ tone = 'gold', children }) {
  return <span className={`tagp${tone === 'gold' ? '' : ` ${tone}`}`}>{children}</span>;
}
