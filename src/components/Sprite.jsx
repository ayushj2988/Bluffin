import { memo } from 'react';

// 12x12 character map, ported from the prototype.
// o outline, b base color, s shade, w face plate, k eyes
const MAP = [
  '...oooooo...',
  '..obbbbbbo..',
  '.obbbbbbbbo.',
  '.obbwwwwwwo.',
  '.obbwkwwkwo.',
  '.obbbbbbbbo.',
  '.obbbbbbbso.',
  '.obbbbbbbso.',
  '.obbbbbbbso.',
  '.osssbbbbso.',
  '.obbo..obbo.',
  '.ooo....ooo.',
];

export const SPRITE_COLORS = {
  coral: ['#ff6b4a', '#b8381f'],
  teal: ['#3fd0b4', '#1f8a77'],
  gold: ['#f2c14e', '#a87f1d'],
  lilac: ['#a98af0', '#6444b8'],
  sky: ['#5aa8ff', '#2a62b8'],
  lime: ['#9be05a', '#5a9a2a'],
  pink: ['#ff8fc7', '#b8467f'],
  sand: ['#d8b48a', '#8a6a44'],
};

const EDGE = '#060a1e';
const CREAM = '#f6ead0';

// Group cells per kind into one path each, so a sprite is 4 elements instead of ~90.
const CELLS = { edge: '', base: '', shade: '', plate: '' };
MAP.forEach((row, y) =>
  [...row].forEach((ch, x) => {
    const cell = `M${x} ${y}h1v1h-1z`;
    if (ch === 'o' || ch === 'k') CELLS.edge += cell;
    else if (ch === 'b') CELLS.base += cell;
    else if (ch === 's') CELLS.shade += cell;
    else if (ch === 'w') CELLS.plate += cell;
  }),
);

function Sprite({ color = 'coral', size, big = false, className = '' }) {
  const [base, shade] = SPRITE_COLORS[color] ?? SPRITE_COLORS.coral;
  const style = typeof size === 'number' ? { width: size, height: size } : undefined;
  return (
    <svg
      className={`sprite${big ? ' big' : ''}${className ? ` ${className}` : ''}`}
      style={style}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d={CELLS.base} fill={base} />
      <path d={CELLS.shade} fill={shade} />
      <path d={CELLS.plate} fill={CREAM} />
      <path d={CELLS.edge} fill={EDGE} />
    </svg>
  );
}

export default memo(Sprite);
