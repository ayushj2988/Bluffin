import { memo } from 'react';

const W = 160;
const H = 90;

function buildScene() {
  const bands = ['#0a1030', '#0c1436', '#0f1a40', '#13214c', '#192a5a'];
  let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

  const stars = Array.from({ length: 46 }, (_, i) => {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * 50);
    const delay = (rnd() * 3).toFixed(1);
    const opacity = (0.4 + rnd() * 0.5).toFixed(2);
    return (
      <rect key={`s${i}`} className="star" style={{ animationDelay: `${delay}s` }} x={x} y={y} width="1" height="1" fill="#f6ead0" opacity={opacity} />
    );
  });

  const ridge = (key, base, amp, f, ph, fill) => {
    let d = '';
    for (let x = 0; x < W; x++) {
      const h = Math.round(base + amp * Math.sin(x * f + ph) + amp * 0.5 * Math.sin(x * f * 2.3 + ph * 1.7));
      d += `M${x} ${H - h}h1v${h}h-1z`;
    }
    return <path key={key} d={d} fill={fill} />;
  };

  const pine = (x, y, i) => {
    const parts = [];
    for (let k = 0; k < 5; k++) {
      parts.push(<rect key={k} x={x - k} y={y + k * 2} width={1 + k * 2 + k} height="2" fill="#070d28" />);
    }
    parts.push(<rect key="t" x={x} y={y + 10} width="1" height="3" fill="#070d28" />);
    return <g key={`p${i}`}>{parts}</g>;
  };

  return (
    <>
      {bands.map((c, i) => (
        <rect key={c} x="0" y={i * 14} width={W} height="15" fill={c} />
      ))}
      {stars}
      <rect x="124" y="10" width="10" height="10" fill="#f6ead0" />
      <rect x="122" y="12" width="2" height="6" fill="#f6ead0" />
      <rect x="134" y="12" width="2" height="6" fill="#f6ead0" />
      <rect x="126" y="8" width="6" height="2" fill="#f6ead0" />
      <rect x="126" y="20" width="6" height="2" fill="#f6ead0" />
      <rect x="128" y="12" width="4" height="4" fill="#d9c9a3" />
      {ridge('r1', 34, 8, 0.05, 1, '#1a2a62')}
      {ridge('r2', 24, 6, 0.07, 3, '#122052')}
      {ridge('r3', 14, 3, 0.09, 5, '#0b1640')}
      {[6, 14, 22, 132, 141, 150, 156].map((x, i) => pine(x, H - 22 - (i % 3) * 2, i))}
      <rect x="0" y={H - 5} width={W} height="5" fill="#070d28" />
    </>
  );
}

const SCENE = buildScene();

function SceneBackground() {
  return (
    <svg className="scene" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      {SCENE}
    </svg>
  );
}

export default memo(SceneBackground);
