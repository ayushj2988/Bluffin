export default function Panel({ tone = 'default', as: Tag = 'div', className = '', children, ...rest }) {
  const cls = ['panel', tone === 'dark' && 'dark', className].filter(Boolean).join(' ');
  return (
    <Tag className={cls} {...rest}>
      {children}
    </Tag>
  );
}
