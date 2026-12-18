import { createSlice } from '@reduxjs/toolkit';

/**
 * Connections the user has added, and which role each one answers.
 *
 * WHAT IS NOT HERE: the API key. Only `hasKey`. See services/llm/secrets.js —
 * a key in this slice would be persisted by redux-persist and copied into
 * every state dump and crash report.
 *
 * `roles` maps a job to a connection id. Nothing in the app names a provider;
 * it asks for a role, and the user decides who answers it. An unset role
 * resolves to the on-device model, which is why the app still works with no
 * connections at all.
 *
 * `status` is the last test result, kept so the list can show a stale-but-
 * useful badge instead of testing every connection on every render.
 */
const initialState = {
  connections: [],
  roles: {
    chat: null,
    translate: null,
    intent: null,
    embed: null,
    search: null,   // a search engine connection; null = built-in Wikipedia
  },
  // Round 133: each job's FALLBACKS, in order, after `roles[job]` (which stays the first — everything that
  // reads `roles.translate` as one id keeps working). "If #1 fails or can't be reached, #2 is tried…"
  fallbacks: {},
};

const connectionsSlice = createSlice({
  name: 'connections',
  initialState,
  reducers: {
    addConnection: {
      reducer(state, action) {
        state.connections.push(action.payload);
      },
      prepare(conn) {
        return {
          payload: {
            headers: {},
            hasKey: false,
            capabilities: {},
            status: null,
            createdAt: new Date().toISOString(),
            ...conn,
          },
        };
      },
    },
    updateConnection(state, action) {
      const i = state.connections.findIndex(c => c.id === action.payload.id);
      if (i !== -1) state.connections[i] = { ...state.connections[i], ...action.payload };
    },
    removeConnection(state, action) {
      const id = action.payload;
      state.connections = state.connections.filter(c => c.id !== id);
      // A role pointing at a deleted connection would resolve to nothing;
      // clearing it hands the role back to the on-device model.
      // Round 133: its first fallback takes its place.
      if (!state.fallbacks) state.fallbacks = {};
      for (const role of Object.keys(state.fallbacks)) state.fallbacks[role] = (state.fallbacks[role] || []).filter(x => x !== id);
      for (const role of Object.keys(state.roles)) {
        if (state.roles[role] === id) {
          const [next, ...rest] = state.fallbacks[role] || [];
          state.roles[role] = next || null;
          state.fallbacks[role] = rest;
        }
      }
    },
    setKeyPresent(state, action) {
      const c = state.connections.find(x => x.id === action.payload.id);
      if (c) c.hasKey = !!action.payload.hasKey;
    },
    setConnectionStatus(state, action) {
      const c = state.connections.find(x => x.id === action.payload.id);
      if (c) {
        c.status = {
          ok: !!action.payload.ok,
          error: action.payload.error || null,
          checkedAt: new Date().toISOString(),
        };
      }
    },
    setRole(state, action) {
      const { role, connectionId } = action.payload;
      state.roles[role] = connectionId || null;
      // The new first one is not also its own fallback.
      if (state.fallbacks?.[role]) state.fallbacks[role] = state.fallbacks[role].filter(x => x !== connectionId);
    },
    /** Round 133: a job's whole order — the first answers, the next ones when it fails. */
    setRoleChain(state, action) {
      const { role } = action.payload;
      const ids = [...new Set((action.payload.ids || []).filter(Boolean))].slice(0, 4);
      state.roles[role] = ids[0] || null;
      if (!state.fallbacks) state.fallbacks = {};
      state.fallbacks[role] = ids.slice(1);
    },
  },
});

export const {
  addConnection, updateConnection, removeConnection,
  setKeyPresent, setConnectionStatus, setRole, setRoleChain,
} = connectionsSlice.actions;

export default connectionsSlice.reducer;
