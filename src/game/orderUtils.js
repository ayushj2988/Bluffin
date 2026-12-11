import { LIMITS, PLAYER_COLORS, ROOM_CODE_ALPHABET } from './constants';

/** Fisher-Yates shuffle, returns a new array. */
export function shuffle(items, rng = Math.random) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function makeRoomCode(rng = Math.random, isTaken = () => false) {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < LIMITS.codeLength; i++) {
      code += ROOM_CODE_ALPHABET[Math.floor(rng() * ROOM_CODE_ALPHABET.length)];
    }
    if (!isTaken(code)) return code;
  }
  throw new Error('Could not generate a free room code');
}

/** Uppercase, drop anything that cannot appear in a code, cap the length. */
export function normalizeCode(input = '') {
  return [...String(input).toUpperCase()]
    .filter((ch) => ROOM_CODE_ALPHABET.includes(ch))
    .join('')
    .slice(0, LIMITS.codeLength);
}

export function isValidCode(code) {
  return code.length === LIMITS.codeLength && [...code].every((ch) => ROOM_CODE_ALPHABET.includes(ch));
}

export function normalizeName(input = '') {
  return String(input).replace(/\s+/g, ' ').trim().slice(0, LIMITS.nameMax);
}

export function isNameTaken(name, players) {
  const wanted = normalizeName(name).toLowerCase();
  return players.some((p) => p.name.trim().toLowerCase() === wanted);
}

/** First palette color not used by anyone in the room. */
export function nextColor(players, preferred) {
  const used = new Set(players.map((p) => p.color));
  if (preferred && !used.has(preferred)) return preferred;
  return PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0];
}
