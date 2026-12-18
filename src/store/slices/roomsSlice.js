import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  rooms: [],
  activeRoom: null,
  participants: [],
  drafts: {},
  // Round 55: every message an assistant posted (or asked to post) to another room — the audit.
  posts: [],
  // Round 56: when I last saw each room (ISO) — what is newer is unread.
  readAt: {},
};

const roomsSlice = createSlice({
  name: 'rooms',
  initialState,
  reducers: {
    setRooms(state, action) { state.rooms = action.payload; },
    /** I saw this room up to `at` (round 56). Never goes back. */
    markRoomRead(state, action) {
      const { roomId, at = new Date().toISOString() } = action.payload || {};
      if (!roomId) return;
      if (!state.readAt) state.readAt = {};
      if (!state.readAt[roomId] || state.readAt[roomId] < at) state.readAt[roomId] = at;
    },
    /** An assistant's post to another room, as it goes: pending → sent | declined | expired (kept: last 300). */
    logRoomPost(state, action) {
      if (!state.posts) state.posts = [];
      const p = action.payload;
      const i = state.posts.findIndex(x => x.id === p.id);
      if (i >= 0) state.posts[i] = { ...state.posts[i], ...p };
      else { state.posts.unshift(p); if (state.posts.length > 300) state.posts.length = 300; }
    },
    addRoom(state, action) {
      const exists = state.rooms.find(r => r.id === action.payload.id);
      if (!exists) state.rooms.unshift(action.payload);
    },
    /** Round 115: the rooms a sign-in brings, in one change (newest first on top). */
    addRooms(state, action) {
      const have = new Set(state.rooms.map(r => r.id));
      const add = (action.payload || []).filter(r => r?.id && !have.has(r.id) && have.add(r.id));
      if (add.length) state.rooms.unshift(...add);
    },
    updateRoom(state, action) {
      const idx = state.rooms.findIndex(r => r.id === action.payload.id);
      if (idx !== -1) state.rooms[idx] = { ...state.rooms[idx], ...action.payload };
      if (state.activeRoom?.id === action.payload.id) {
        state.activeRoom = { ...state.activeRoom, ...action.payload };
      }
    },
    deleteRoom(state, action) {
      const id = action.payload;
      state.rooms = state.rooms.filter(r => r.id !== id);
      if (state.drafts) delete state.drafts[id];
      if (state.activeRoom?.id === id) {
        state.activeRoom = null;
        state.participants = [];
      }
    },
    /** Round 115: many rooms' latest activity at once ({ roomId: at }) — one change per burst. */
    touchRooms(state, action) {
      const at = action.payload || {};
      for (const r of state.rooms) {
        const t = at[r.id];
        if (t && (r.draft || (r.updatedAt || '') < t)) { r.updatedAt = t; r.draft = false; }
      }
    },

    updateRoomMeta(state, action) {
      const { roomId, changes } = action.payload;
      const idx = state.rooms.findIndex(r => r.id === roomId);
      if (idx !== -1) state.rooms[idx] = { ...state.rooms[idx], ...changes };
      if (state.activeRoom?.id === roomId) {
        state.activeRoom = { ...state.activeRoom, ...changes };
      }
    },


    setParticipantLang(state, action) {
      const { participantId, lang } = action.payload;
      const p = state.participants.find(x => x.userId === participantId);
      if (p) p.lastDetectedLang = lang;
    },
    setActiveRoom(state, action) { state.activeRoom = action.payload; },
    clearActiveRoom(state) { state.activeRoom = null; state.participants = []; },
    setParticipants(state, action) { state.participants = action.payload; },
    addParticipant(state, action) {
      if (!state.participants.find(p => p.userId === action.payload.userId)) {
        state.participants.push(action.payload);
      }
    },
    removeParticipant(state, action) {
      state.participants = state.participants.filter(p => p.userId !== action.payload);
    },
    updateParticipant(state, action) {
      const idx = state.participants.findIndex(p => p.userId === action.payload.userId);
      if (idx !== -1) state.participants[idx] = { ...state.participants[idx], ...action.payload };
    },

    // ── Drafts (input text survives leaving the room) ──────────────────────
    setDraft(state, action) {
      const { roomId, text, editingId } = action.payload || {};
      if (!roomId) return;
      if (!state.drafts) state.drafts = {};          // ← rehydrated old state
      if (!text && !editingId) { delete state.drafts[roomId]; return; }
      state.drafts[roomId] = { text: text || '', editingId: editingId || null };
    },
    clearDraft(state, action) {
      if (!state.drafts) return;
      delete state.drafts[action.payload];
    },
    /** Merge conversation settings into the room (and the live activeRoom copy). */
    updateRoomSettings(state, action) {
      const { roomId, settings } = action.payload;
      const merge = (r) => ({ ...r, settings: { ...(r.settings || {}), ...settings } });
      const idx = state.rooms.findIndex(r => r.id === roomId);
      if (idx !== -1) state.rooms[idx] = merge(state.rooms[idx]);
      if (state.activeRoom?.id === roomId) state.activeRoom = merge(state.activeRoom);
    },

  },
});

export const {
  setRooms, addRoom, addRooms, updateRoom, deleteRoom, updateRoomMeta, touchRooms, logRoomPost, markRoomRead,
  setActiveRoom, clearActiveRoom,
  setParticipants, addParticipant, removeParticipant, updateParticipant, setParticipantLang,
  setDraft, clearDraft, updateRoomSettings
} = roomsSlice.actions;

export default roomsSlice.reducer;
