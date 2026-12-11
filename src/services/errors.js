// One error type for every service call. The server sends these same codes.

export class ServiceError extends Error {
  constructor(code, message) {
    super(message ?? code);
    this.name = 'ServiceError';
    this.code = code;
  }
}

const MESSAGES = {
  'invalid-name': 'Enter a name between 1 and 12 characters.',
  'name-taken': 'Someone in that room already has this name. Pick another.',
  'invalid-code': 'Room codes are 4 characters.',
  'not-found': 'No room with that code. Check it and try again.',
  'room-full': 'That room is full.',
  'already-started': 'That game already started. Wait for the next round.',
  'not-host': 'Only the host can do that.',
  'not-enough-players': 'You need at least 3 players to start.',
  'wrong-phase': 'That is not possible right now.',
  'not-in-room': 'You are not in that room anymore.',
  'vote-locked': 'Your vote is already locked in.',
  'invalid-vote': 'Pick another player to vote for.',
  'invalid-setting': 'That setting is not available.',
  'auth-failed': 'Could not connect. Refresh the page and try again.',
  'voice-unavailable': 'Voice chat is not set up on this server.',
  'server-busy': 'The server is full right now. Try again in a minute.',
  'rate-limited': 'Too many actions at once. Slow down a little.',
  network: 'Network problem. Check your connection and try again.',
};

export function describeError(err) {
  if (!err) return '';
  return MESSAGES[err.code] ?? 'Something went wrong. Try again.';
}
