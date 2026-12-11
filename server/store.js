// Applies the ops returned by the rules engine to an in-memory room state.
import { DELETE } from './engine.js';

export function applyOps(state, ops) {
  for (const op of ops) {
    if (op.col === 'room') {
      if (op.kind === 'set') state.room = structuredClone(op.data);
      else for (const [k, v] of Object.entries(op.data)) v === DELETE ? delete state.room[k] : (state.room[k] = structuredClone(v));
      continue;
    }
    const col = state[op.col];
    if (op.kind === 'delete') delete col[op.id];
    else if (op.kind === 'set') col[op.id] = { uid: op.id, ...structuredClone(op.data) };
    else if (col[op.id]) for (const [k, v] of Object.entries(op.data)) v === DELETE ? delete col[op.id][k] : (col[op.id][k] = structuredClone(v));
  }
}
