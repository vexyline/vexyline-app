import { configureStore, combineReducers } from '@reduxjs/toolkit';
import { persistStore, persistReducer, createMigrate, FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER } from 'redux-persist';
import { safeStorage, safeSerialize } from './safeStorage';

import authReducer from './slices/authSlice';
import roomsReducer from './slices/roomsSlice';
import wsReducer from './slices/wsSlice';
import uiReducer from './slices/uiSlice';
import translationCacheReducer from './slices/translationCacheSlice';
import contextProfileReducer from './slices/contextProfileSlice';
import notebookReducer, { patchArtifact } from './slices/notebookSlice';
import { fillPending } from './notebookFiles';
import { notebookTransform } from './notebookTransform';
import contactsReducer from './slices/contactsSlice';
import playerReducer from './slices/playerSlice';
import connectionsReducer from './slices/connectionsSlice';
import privacyReducer from './slices/privacySlice';
import mcpReducer from './slices/mcpSlice';
import instancesReducer from './slices/instancesSlice';
import jobsReducer from './slices/jobsSlice';
import { bindJobs } from '../services/jobs/jobs';
import { ragListener } from '../services/rag/listeners';

import { messageStore } from '../db/store';
import { touchRooms } from './slices/roomsSlice';
import { BRAND_ASSISTANT } from './slices/contactsSlice';
import { upgradeCloudDefault } from '../services/server/cloudDefault';

const migrations = {
  2: (state) => state,   // was a no-op in practice; kept so the version chain stays intact
  3: (state) => {
    if (!state?.rooms) return state;
    const { messages: _m, ...rooms } = state.rooms;
    // Also drop `drafts` here if useRoomDraft no longer dispatches setDraft.
    return {
      ...state,
      rooms: { ...rooms, rooms: (rooms.rooms || []).map(({ lastMessage: _l, ...r }) => r) },
    };
  },
  4: (state) => ({
    ...state,
    ui: {
      ...state.ui,
      autoDetectLang: state.ui?.autoDetectLang ?? true,
      translationTiers: state.ui?.translationTiers ?? { cache: true, local: true, hosted: false },
      translationFormality: state.ui?.translationFormality ?? 'auto',
      translationDomain: state.ui?.translationDomain ?? 'general',
    },
  }),
  // Round 73: builds without a .env named the built-in assistant "Vox" (the web app): it is Vexy.
  6: (state) => ({
    ...state,
    contacts: state.contacts ? {
      ...state.contacts,
      contacts: (state.contacts.contacts || []).map(c => (c.id === 'assistant_brand' && c.name === 'Vox'
        ? { ...c, name: BRAND_ASSISTANT.name, blueprint: BRAND_ASSISTANT.blueprint, systemPrompt: BRAND_ASSISTANT.systemPrompt, memoryFocus: BRAND_ASSISTANT.memoryFocus }
        : c)),
    } : state.contacts,
  }),
  // Round 115: Claude Haiku is the Cloud's default (then the free model) — a saved "vx-free" → "auto".
  7: (state) => ({ ...state, connections: upgradeCloudDefault(state.connections) }),
  5: (state) => ({
    ...state,
    notebook: {
      ...state.notebook,
      artifacts: (state.notebook?.artifacts || []).map(a =>
        (a.type === 'notes' ? { ...a, type: 'note' } : a)),
    },
  }),
};

const persistConfig = {
  key: 'root',
  // AsyncStorage, guarded: an unreadable row is never replaced by an empty
  // start, an over-large save is refused, a good copy is kept (safeStorage.js).
  storage: safeStorage,
  // Round 190: a part that JSON cannot write is written without what it cannot, never left out.
  serialize: safeSerialize,
  // Must equal the highest key in `migrations`: redux-persist only runs
  // migrations up to this number. It was 4 while migration 5 existed, so the
  // notes → note rename never ran.
  version: 7,
  migrate: createMigrate(migrations, { debug: __DEV__ }),
  // Write at most once a second: persisting on every action serialised the
  // whole (large) notebook many times per second during streaming.
  throttle: 1000,
  // Round 133: no 5-second limit on reading the saved state — when it ran out (a slow phone, WebKit holding
  // the read while the page before it finished a write) the app started EMPTY and saved that over
  // everything. safeStorage waits instead, and never overwrites what it could not read.
  timeout: 0,
  // Long Notebook text goes to files, so this row stays small (Android can't
  // read back a row past ~2 MB) — store/notebookTransform.js.
  transforms: [notebookTransform],
  // translationCache is NOT persisted here any more: it has its own table
  // (db/translationCache) — a new translation was rewriting this whole row.
  whitelist: ['auth', 'rooms', 'contextProfile', 'notebook', 'ui', 'contacts', 'connections', 'privacy', 'mcp', 'instances'],
};

const rootReducer = combineReducers({
  auth: authReducer,
  rooms: roomsReducer,
  ws: wsReducer,
  ui: uiReducer,
  translationCache: translationCacheReducer,
  contextProfile: contextProfileReducer,
  notebook: notebookReducer,
  contacts: contactsReducer,
  player: playerReducer,
  connections: connectionsReducer,
  jobs: jobsReducer,
  privacy: privacyReducer,
  mcp: mcpReducer,
  instances: instancesReducer,
});

const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }).prepend(ragListener.middleware),
});

export const persistor = persistStore(store, null, () => {
  // Round 182: long Library texts that were still coming back from the web's / desktop app's file store
  // when the saved state was read (store/notebookFiles.js).
  fillPending(store.getState, store.dispatch, patchArtifact).catch(() => {});
});

// THE WEB (round 73): saving is throttled, so a reload right after a change (just after "Try without
// account") lost it. When the page goes away, what is pending is written now — localStorage writes
// were synchronous, so they landed before the page unloaded.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && typeof document !== 'undefined') {
  window.addEventListener('pagehide', () => { try { safeStorage.unloading(); persistor.flush(); } catch { /* the page is going anyway */ } });
  window.addEventListener('pageshow', (e) => { if (e.persisted) safeStorage.resumed(); });
  // Round 77: the state is in IndexedDB now (writes finish a moment later), so it is also saved as
  // soon as the tab is hidden — switching away, or the first step of closing it.
  document.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden') { try { persistor.flush(); } catch { /* */ } } });
}

// Any message: the room moves up the list — and a new chat (draft) appears in it.
// Round 91: never BACK down the list — a catch-up brings older messages after newer ones, and each
// moved the room again ("rooms jumping from here and there" after signing in).
// Round 115: a catch-up of hundreds of messages moved the list once per message — now once per burst
// (each room to its newest time), the next tick.
let touched = null;
messageStore.setActivitySink((roomId, at) => {
  if (!touched) {
    touched = {};
    setTimeout(() => { const t = touched; touched = null; store.dispatch(touchRooms(t)); }, 16);
  }
  if (!touched[roomId] || touched[roomId] < at) touched[roomId] = at;
});
bindJobs(store.dispatch);

export default store;
