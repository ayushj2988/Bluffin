// Bot roster and demo rooms for the mock service.

export const BOTS = [
  { name: 'Mira', color: 'teal' },
  { name: 'Juno', color: 'lilac' },
  { name: 'Kabir', color: 'gold' },
  { name: 'Sana', color: 'sky' },
  { name: 'Dev', color: 'lime' },
  { name: 'Zed', color: 'pink' },
  { name: 'Noor', color: 'sand' },
  { name: 'Rhea', color: 'coral' },
];

// Codes you can type on the Join screen.
//   K7QX  open lobby hosted by Mira
//   FULL  eight players, no free seat
//   PLAY  round already in progress
export const DEMO_ROOMS = {
  K7QX: { host: 'Mira', bots: ['Mira', 'Juno', 'Kabir', 'Sana'], phase: 'lobby' },
  FULL: { host: 'Mira', bots: BOTS.map((b) => b.name), phase: 'lobby' },
  PLAY: { host: 'Mira', bots: ['Mira', 'Juno', 'Kabir', 'Sana'], phase: 'discussion' },
};

export const botUid = (name) => `bot-${name.toLowerCase()}`;
