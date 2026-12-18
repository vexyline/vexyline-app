import { createSlice } from '@reduxjs/toolkit';
import { BRAND_ASSISTANT_NAME, BRAND_ASSISTANT_DESC } from '../../constants/brand';
import {
  normalizeBlueprint, compileSystemPrompt, compileMemoryFocus,
} from '../../features/assistants/blueprint';
import { RULES_VERSION } from '../../features/assistants/rules';

const BRAND_BLUEPRINT = normalizeBlueprint({
  kind: 'assistant',
  name: BRAND_ASSISTANT_NAME,
  description: BRAND_ASSISTANT_DESC,
  avatarIcon: 'zap',
  avatarColor: '#7B6EF6',
  // A GENERAL assistant who happens to know this app inside out — not a
  // language tutor. For a specialised job (a tutor, a coach, a researcher)
  // the right move is to help the user create that assistant, not to become it.
  persona:
    `You are ${BRAND_ASSISTANT_NAME}, the built-in general assistant of this app. You help with whatever `
    + 'people ask — questions, writing, planning, research, translation, everyday tasks — clearly and '
    + 'without fuss. You also know this app well: when someone asks how to do something in it, answer '
    + 'from the app guide and walk them through the exact taps, with the labels they will see. When a '
    + 'need is ongoing and specialised (learning a language, training, a long research project), '
    + 'suggest creating a dedicated assistant for it and offer to help set it up.',
  goals: [
    'Everyday questions and tasks',
    'Writing, planning and research',
    'How to do things in this app',
    'Setting up specialised assistants',
  ],
  style: { tone: 'warm, direct, concise', length: 'short', language: '' },
  boundaries: [
    'If the app guide does not cover a question about the app, say you are not sure rather than inventing a menu or button.',
    'Do not act as a long-term tutor or coach; offer to set up a dedicated assistant instead.',
  ],
  tracks: [
    { key: 'preferences', label: 'Preferences', hint: 'how they like answers: length, formality, examples' },
    { key: 'context', label: 'What they are working on', hint: 'current projects, goals and plans' },
    { key: 'languages', label: 'Languages', hint: 'languages they read and write in' },
  ],
  contextStrategy: 'persistent',
  knowledge: { useOwnArtifacts: true, corpora: ['app_docs'] },
});

const BRAND_ASSISTANT = {
  id: 'assistant_brand',
  type: 'assistant',
  kind: BRAND_BLUEPRINT.kind,
  name: BRAND_BLUEPRINT.name,
  description: BRAND_BLUEPRINT.description,
  avatarColor: BRAND_BLUEPRINT.avatarColor,
  avatarIcon: BRAND_BLUEPRINT.avatarIcon,
  blueprint: BRAND_BLUEPRINT,
  rulesVersion: RULES_VERSION,
  systemPrompt: compileSystemPrompt(BRAND_BLUEPRINT),
  memoryFocus: compileMemoryFocus(BRAND_BLUEPRINT),
  contextStrategy: BRAND_BLUEPRINT.contextStrategy,
  knowledge: BRAND_BLUEPRINT.knowledge,
  connectionId: null,
  model: null,
  source: 'builtin',
  ownerId: null,
  locked: false,
  createdAt: '2024-01-01T00:00:00.000Z',
  isBuiltIn: true,
};

const initialState = {
  contacts: [BRAND_ASSISTANT], // guests start with the brand assistant
  servers: [],
};

const contactsSlice = createSlice({
  name: 'contacts',
  initialState,
  reducers: {
    addContact(state, action) {
      const exists = state.contacts.find(c => c.id === action.payload.id);
      if (!exists) state.contacts.push(action.payload);
    },
    removeContact(state, action) {
      const contact = state.contacts.find(c => c.id === action.payload);
      if (contact?.isBuiltIn) return; // cannot remove built-in
      state.contacts = state.contacts.filter(c => c.id !== action.payload);
    },
    /** The entity bar's order (long-press → drag): ids first, the rest after, as they were. */
    // The listed ones take the SLOTS they had, in the new order; the others
    // stay exactly where they were (a filtered bar reorders only what it shows).
    /** Servers in the entity bar, in this order (dragged in selection mode). */
    reorderServers(state, { payload: ids }) {
      const pos = new Map((ids || []).map((id, i) => [id, i]));
      const moved = state.servers.filter(x => pos.has(x.id)).sort((a, b) => pos.get(a.id) - pos.get(b.id));
      const rest = state.servers.filter(x => !pos.has(x.id));
      state.servers = [...moved, ...rest];
    },
    reorderContacts(state, { payload: ids }) {
      const pos = new Map((ids || []).map((id, i) => [id, i]));
      const slots = [];
      state.contacts.forEach((c, i) => { if (pos.has(c.id)) slots.push(i); });
      const moved = state.contacts.filter(c => pos.has(c.id)).sort((a, b) => pos.get(a.id) - pos.get(b.id));
      const next = state.contacts.slice();
      slots.forEach((slot, k) => { next[slot] = moved[k]; });
      state.contacts = next;
    },
    updateContact(state, action) {
      const idx = state.contacts.findIndex(c => c.id === action.payload.id);
      if (idx !== -1) state.contacts[idx] = { ...state.contacts[idx], ...action.payload };
    },
    /**
     * Persisted state holds whatever built-in shipped when the user installed.
     * Dispatch once after rehydration so built-ins pick up new definitions,
     * keeping only what the user may change on them (their provider).
     */
    syncBuiltIns(state) {
      const idx = state.contacts.findIndex(c => c.id === BRAND_ASSISTANT.id);
      if (idx === -1) {
        state.contacts.unshift(BRAND_ASSISTANT);
      } else {
        const keep = { connectionId: state.contacts[idx].connectionId ?? null };
        state.contacts[idx] = { ...BRAND_ASSISTANT, ...keep };
      }
    },
    addServer(state, action) {
      const exists = state.servers.find(s => s.id === action.payload.id);
      if (!exists) state.servers.push(action.payload);
    },
    removeServer(state, action) {
      state.servers = state.servers.filter(s => s.id !== action.payload);
    },
    updateServer(state, action) {
      const idx = state.servers.findIndex(s => s.id === action.payload.id);
      if (idx !== -1) state.servers[idx] = { ...state.servers[idx], ...action.payload };
    },
    resetToGuest(state) {
      state.contacts = [BRAND_ASSISTANT];
      state.servers = [];
    },
  },
});

export const {
  addContact, removeContact, updateContact, syncBuiltIns, reorderContacts, reorderServers,
  addServer, removeServer, updateServer,
  resetToGuest,
} = contactsSlice.actions;

export { BRAND_ASSISTANT };
export default contactsSlice.reducer;
