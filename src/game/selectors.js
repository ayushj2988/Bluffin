import { BAR_SEGMENTS, LIMITS, TIMINGS, WINNERS } from './constants';

export const byJoinOrder = (players) => [...players].sort((a, b) => a.joinedAt - b.joinedAt);
export const getPlayer = (players, uid) => players.find((p) => p.uid === uid) ?? null;
export const isHost = (room, uid) => !!room && !!uid && room.hostUid === uid;

/** Who still counts for "everyone is ready" and vote totals. */
export const activePlayers = (players) => players.filter((p) => p.connected);

export function canStart(room, players, uid) {
  if (!isHost(room, uid)) return { ok: false, reason: 'Only the host can start.' };
  if (players.length < LIMITS.minPlayers) {
    return { ok: false, reason: `Need at least ${LIMITS.minPlayers} players.` };
  }
  return { ok: true, reason: '' };
}

export function readyCount(players) {
  return players.filter((p) => p.ready).length;
}

/** Players that have not pressed Continue yet (role phase). */
export function waitingOnRole(players) {
  return activePlayers(players).filter((p) => !p.ready).length;
}

/** Voted / eligible. Away players who never voted are not counted as eligible. */
export function voteProgress(players) {
  const eligible = players.filter((p) => p.connected || p.hasVoted);
  return { voted: eligible.filter((p) => p.hasVoted).length, total: eligible.length };
}

export function blocksOn(remainingMs, totalMs, segments = BAR_SEGMENTS) {
  if (!totalMs) return 0;
  const ratio = Math.max(0, Math.min(1, remainingMs / totalMs));
  return Math.ceil(ratio * segments);
}

export function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

/**
 * Suggested speaker. room.turn = { index, startedAt } is written by the server whenever
 * someone finishes early; otherwise the index advances on a fixed interval, derived from the clock.
 */
export function currentTurn(room, players, nowMs) {
  const order = room?.speakingOrder ?? [];
  const turn = room?.turn ?? { index: 0, startedAt: nowMs };
  let index = turn.index + Math.floor(Math.max(0, nowMs - turn.startedAt) / TIMINGS.turnMs);
  const present = new Set(players.map((p) => p.uid));
  while (index < order.length && !present.has(order[index])) index++; // skip people who left
  const finished = index >= order.length;
  return { index, finished, uid: finished ? null : order[index] };
}

/** Rows for the speaking-order list: state is 'done' | 'current' | 'next'. */
export function speakingRows(room, players, nowMs) {
  const turn = currentTurn(room, players, nowMs);
  const rows = [];
  (room?.speakingOrder ?? []).forEach((uid, i) => {
    const player = getPlayer(players, uid);
    if (!player) return;
    const state = i < turn.index ? 'done' : i === turn.index ? 'current' : 'next';
    rows.push({ player, state, orderIndex: i });
  });
  return { rows, turn };
}

/** Public results rows: every player with their vote count, highest first. */
export function tallyRows(room, players) {
  const tally = room?.tally ?? {};
  return players
    .map((p) => ({ player: p, votes: tally[p.uid] ?? 0 }))
    .sort((a, b) => b.votes - a.votes || a.player.name.localeCompare(b.player.name));
}

/** Who had the most votes, or null on a tie for first or when nobody voted. */
export function topVoted(rows) {
  if (!rows.length || rows[0].votes === 0) return null;
  const tied = rows.filter((r) => r.votes === rows[0].votes);
  return tied.length === 1 ? tied[0].player : null;
}

export function verdictFor(room) {
  return room?.winner === WINNERS.CREW
    ? { title: 'CREW WINS', tone: 'crew' }
    : { title: 'IMPOSTER WINS', tone: 'imposter' };
}
