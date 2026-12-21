import { createSlice } from '@reduxjs/toolkit';
import { DEFAULT_LLM_ID, DEFAULT_STT_ID } from '../../constants/models';
import { DEFAULT_VOICE_ID } from '../../constants/voices';

const initialState = {
  activeTheme: 'terminal',
  micMode: 'tap',
  aiMode: 'silent',
  activeSheet: null,
  isOnline: true,
  networkQuality: 'good',
  appLanguage: null,
  onboardingDone: false,       // true after user picks languages
  defaultSourceLang: 'en',
  defaultTargetLang: 'es',

  autoDetectLang: true,
  // Rooms without their own choice translate like this (round 38 M5).
  defaultTranslationMode: 'always',
  // New rooms (and rooms that never chose) transcribe voice messages as they come (round 83).
  defaultTranscribeVoice: false,
  // Voice mode sends at each pause and keeps listening (round 86).
  voiceHandsFree: false,
  // Live captions in calls: lines in other languages translated into yours (round 86).
  captionsTranslate: true,
  // Round 177: on a phone, voice mode hears through the phone's own speech recognition first (words as
  // you speak, no upload); off: the Speech to text provider / the on-device model, as before.
  sttPhoneFirst: true,
  callTranscriptInChat: true,   // round 92: a call's spoken lines kept as messages
  // Round 137: calls — the sounds (mute / unmute / join / leave), how people are laid out
  // ('auto' | 'grid' | 'speaker'), the desktop overlay (on, which corner), your own shortcuts
  // ({ action: 'Ctrl+Shift+M' | null } over the defaults).
  callSounds: true,
  callLayout: 'auto',
  callOverlay: false,
  callOverlayCorner: 'top-right',
  // Round 139: the Linux app's microphone and speakers for calls (cpal device ids; null = the system's).
  callMic: null,
  callSpeakers: null,
  shortcuts: {},
  ownProviderFor: {},            // '<server>:<assistant>' → ask that server assistant with your own provider (round 39)
  translationTiers: { cache: true, local: true, hosted: false },
  translationFormality: 'auto',
  translationDomain: 'general',

  // ── On-device AI ─────────────────────────────────────────────────────────
  // Both are IDs into constants/models.js and constants/voices.js, never the
  // model factories themselves — factories aren't serialisable and would break
  // redux-persist.
  //
  // Changing either REMOUNTS ETModelHost (RootNavigator keys on them), which
  // reloads the engine. Cheap when warm, a download when cold. Confirm before
  // changing, and never mid-generation.
  activeLLMModel: DEFAULT_LLM_ID,
  activeVoice: DEFAULT_VOICE_ID,
  activeSTTModel: DEFAULT_STT_ID,
  // GGUF models (round 118): 'auto' — the GPU when there is one; 'cpu' — never (services/gguf/store).
  ggufGpu: 'auto',
  autoSpeakReplies: false,     // read replies/translations aloud (Settings → Conversations & appearance)
  ttsSpeed: 1.0,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    // Read text exactly as written (no markdown/code cleaning) — Voices page.
    setSpeechRaw(state, { payload }) { state.speechRaw = !!payload; },
    setTheme(state, action) {
      state.activeTheme = action.payload;
    },
    setCallSounds(state, { payload }) { state.callSounds = payload !== false; },
    setCallLayout(state, { payload }) { state.callLayout = ['auto', 'grid', 'speaker'].includes(payload) ? payload : 'auto'; },
    setCallOverlay(state, { payload }) { state.callOverlay = !!payload; },
    setCallAudioDevice(state, { payload }) {
      const id = typeof payload?.id === 'string' && payload.id.length < 512 ? payload.id : null;
      if (payload?.kind === 'mic') state.callMic = id; else if (payload?.kind === 'speakers') state.callSpeakers = id;
    },
    setCallOverlayCorner(state, { payload }) { state.callOverlayCorner = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'custom'].includes(payload) ? payload : 'top-right'; },
    /** { action, combo } — combo null: no shortcut; undefined: back to the default. */
    setShortcut(state, { payload }) {
      const next = { ...(state.shortcuts || {}) };
      if (payload?.combo === undefined) delete next[payload?.action]; else next[payload.action] = payload.combo;
      state.shortcuts = next;
    },
    resetShortcuts(state) { state.shortcuts = {}; },
    setMicMode(state, action) {
      state.micMode = action.payload;
    },
    setAiMode(state, action) {
      state.aiMode = action.payload;
    },
    setActiveSheet(state, action) {
      state.activeSheet = action.payload;
    },
    setOnlineStatus(state, action) {
      state.isOnline = action.payload;
    },
    setNetworkQuality(state, action) {
      state.networkQuality = action.payload;
    },
    setAppLanguage(state, action) {
      state.appLanguage = action.payload;
    },
    setOnboardingDone(state, action) {
      state.onboardingDone = action.payload !== false;
    },
    setDefaultLanguages(state, action) {
      state.defaultSourceLang = action.payload.sourceLang;
      state.defaultTargetLang = action.payload.targetLang;
      state.onboardingDone = true;
    },

    setActiveLLMModel(state, action) {
      state.activeLLMModel = action.payload || DEFAULT_LLM_ID;
    },
    setGgufGpu(state, action) { state.ggufGpu = action.payload === 'cpu' ? 'cpu' : 'auto'; },
    setActiveSTTModel(state, action) {
      state.activeSTTModel = action.payload || DEFAULT_STT_ID;
    },
    /** On-device embedding model for semantic search (null = off). */
    setLocalEmbedModel(state, action) {
      state.localEmbedModel = action.payload || null;
    },
    setActiveVoice(state, action) {
      state.activeVoice = action.payload || DEFAULT_VOICE_ID;
    },
    setAutoSpeakReplies(state, action) {
      state.autoSpeakReplies = action.payload !== false;
    },
    setTtsSpeed(state, action) {
      const v = Number(action.payload);
      state.ttsSpeed = Number.isFinite(v) ? Math.min(Math.max(v, 0.5), 2) : 1.0;
    },
    setAutoDetectLang(state, action) { state.autoDetectLang = action.payload !== false; },
    setOwnProviderFor(state, action) {
      const { key, on } = action.payload || {};
      if (!key) return;
      state.ownProviderFor = { ...(state.ownProviderFor || {}) };
      if (on) state.ownProviderFor[key] = true; else delete state.ownProviderFor[key];
    },
    setDefaultTranscribeVoice(state, action) { state.defaultTranscribeVoice = !!action.payload; },
    setVoiceHandsFree(state, action) { state.voiceHandsFree = !!action.payload; },
    setCaptionsTranslate(state, action) { state.captionsTranslate = !!action.payload; },
    setSttPhoneFirst(state, action) { state.sttPhoneFirst = !!action.payload; },
    setCallTranscriptInChat(state, action) { state.callTranscriptInChat = !!action.payload; },
    setDefaultTranslationMode(state, action) { state.defaultTranslationMode = ['always', 'incoming', 'off'].includes(action.payload) ? action.payload : 'always'; },
    setTranslationTiers(state, action) { state.translationTiers = action.payload; },
    setTranslationFormality(state, action) { state.translationFormality = action.payload; },
    setTranslationDomain(state, action) { state.translationDomain = action.payload; },
    // You (round 42 U2): your picture and colour — the colour paints your header; both go to your hosts.
    setMyProfile(state, action) {
      const p = action.payload || {};
      if (p.color !== undefined) state.myColor = p.color || null;
      if (p.avatarUri !== undefined) state.myAvatarUri = p.avatarUri || null;
    },
  },
});

export const {
  setCallSounds,
  setCallLayout,
  setCallOverlay,
  setCallAudioDevice,
  setCallOverlayCorner,
  setShortcut,
  resetShortcuts,
  setTheme,
  setMicMode,
  setOwnProviderFor,
  setAiMode,
  setActiveSheet,
  setOnlineStatus,
  setNetworkQuality,
  setAppLanguage,
  setOnboardingDone,
  setDefaultLanguages,
  setActiveLLMModel,
  setGgufGpu,
  setActiveSTTModel,
  setActiveVoice,
  setLocalEmbedModel,
  setAutoSpeakReplies,
  setDefaultTranscribeVoice,
  setVoiceHandsFree,
  setCaptionsTranslate,
  setSttPhoneFirst,
  setCallTranscriptInChat,
  setTtsSpeed,
  setAutoDetectLang,
  setDefaultTranslationMode,
  setMyProfile,
  setTranslationTiers,
  setTranslationFormality,
  setTranslationDomain,
  setSpeechRaw,
} = uiSlice.actions;

export default uiSlice.reducer;
