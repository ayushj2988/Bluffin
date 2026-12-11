// Shared, pure constants. No React.

export const PHASES = Object.freeze({
  LOBBY: 'lobby',
  ROLE: 'role',
  DISCUSSION: 'discussion',
  VOTING: 'voting',
  RESULTS: 'results',
});

export const ROLES = Object.freeze({ CREW: 'crew', IMPOSTER: 'imposter' });
export const WINNERS = Object.freeze({ CREW: 'crew', IMPOSTER: 'imposter' });

export const CATEGORIES = ['Movies', 'Actors', 'Cities', 'Food', 'Animals', 'Sports', 'Brands', 'Random'];
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
export const DEFAULT_SETTINGS = Object.freeze({ category: 'Food', difficulty: 'Medium' });

export const TIMINGS = Object.freeze({
  roleMs: 45_000, // safety net: role phase ends when everyone continues, or after this
  discussionMs: 120_000,
  votingMs: 120_000,
  turnMs: 20_000, // suggested speaker advances on this interval
  tickMs: 250, // display clock resolution
});

export const LIMITS = Object.freeze({
  minPlayers: 3,
  maxPlayers: 8,
  nameMax: 12,
  codeLength: 4,
});

// No O, 0, I or 1.
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// One color per player; 8 colors for 8 seats. Palettes live in components/Sprite.jsx.
export const PLAYER_COLORS = ['coral', 'teal', 'gold', 'lilac', 'sky', 'lime', 'pink', 'sand'];

export const BAR_SEGMENTS = 12;
export const LOW_TIME_MS = 10_000;
