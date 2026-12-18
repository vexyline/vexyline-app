/**
 * A room owns where messages GO, never where they come from. The language of
 * an utterance is detected per message and remembered on the participant
 * (`lastDetectedLang`), because one person speaks several languages and one
 * room hosts several people.
 *
 * resolveRoomSettings layers: defaults → room.targetLang (legacy field) →
 * room.settings → ui.defaultTargetLang for anything still null. Storing null
 * rather than a baked value means a room created before the user changed
 * their default follows the new one until they pin it explicitly.
 */
export const DEFAULT_ROOM_SETTINGS = {
  targetLang: null,
  sttHint: 'auto',

  // Directional memory: detectedLang -> targetLang.
  // Written by the translate action menu, read by the pipeline. A room where
  // you translated ru→es once keeps sending Russian to Spanish, and es→ru
  // sends Spanish back, without either choice overwriting the other.
  langRoutes: {},

  // null: as in Settings → Translation ("Translate automatically" — round 38 M5).
  translationMode: null,
  liveTranslate: true,
  speakTranslations: false,
  formality: 'auto',
  domain: 'general',
  minDetectChars: 12,

  // Voice messages turned into text as they come (round 83). null: as in Settings → Rooms.
  transcribeVoice: null,
};

export const APP_TRANSLATION_MODES = [
  { id: 'always',   label: 'Everything',    meta: 'Detected and translated, both ways' },
  { id: 'incoming', label: 'Incoming only', meta: 'Your own messages are sent as-is' },
  { id: 'off',      label: 'Off',           meta: 'Nothing is translated unless you ask' },
];

export const TRANSLATION_MODES = [
  { id: 'default',  label: 'As in Settings', meta: 'Follows Settings → Translation' },
  { id: 'always',   label: 'Everything',    meta: 'Both sides are translated' },
  { id: 'incoming', label: 'Incoming only', meta: 'Your own messages are sent as-is' },
  { id: 'off',      label: 'Off',           meta: 'Plain conversation, no translation' },
];

export const FORMALITY_OPTIONS = [
  { id: 'auto',   label: 'Match the speaker' },
  { id: 'formal', label: 'Formal',  meta: 'usted / Sie / vous' },
  { id: 'casual', label: 'Casual',  meta: 'tú / du / tu' },
];

export const DOMAIN_OPTIONS = [
  { id: 'general',   label: 'General' },
  { id: 'casual',    label: 'Everyday',  meta: 'Idioms kept, slang preserved' },
  { id: 'technical', label: 'Technical', meta: 'Terms left untranslated' },
  { id: 'medical',   label: 'Medical',   meta: 'Literal, no paraphrase' },
  { id: 'legal',     label: 'Legal',     meta: 'Literal, no paraphrase' },
];

/**
 * Where should text detected as `from` go?
 *   explicit route → roster languages (minus the speaker) → room target.
 * Returns an array: one utterance can fan out to several listeners.
 */
export function resolveTargets(from, { langRoutes = {}, targetLang }, rosterLangs = []) {
  if (from && langRoutes[from]) return [langRoutes[from]];
  const others = rosterLangs.filter(l => l && l !== from);
  if (others.length) return [...new Set(others)];
  return targetLang && targetLang !== from ? [targetLang] : [];
}

export function resolveRoomSettings(room, ui = {}) {
  const s = { ...DEFAULT_ROOM_SETTINGS, ...(room?.settings || {}) };
  s.targetLang = s.targetLang || room?.targetLang || ui.defaultTargetLang || 'en';
  // The room's own choice, else the app's (round 38 M5).
  s.translationModeOwn = s.translationMode || null;
  s.translationMode = s.translationMode || ui.defaultTranslationMode || 'always';
  s.transcribeVoiceOwn = typeof s.transcribeVoice === 'boolean' ? s.transcribeVoice : null;
  s.transcribeVoice = typeof s.transcribeVoice === 'boolean' ? s.transcribeVoice : !!ui.defaultTranscribeVoice;
  return s;
}

/**
 * Hints for the tiers that can actually honour them (ExecuTorch LLM + server).
 * MLKit ignores them; the dictionary tier ignores them. Returning null keeps
 * the cache key clean for the default case so existing entries stay valid.
 */
export function translationHints(s) {
  if (s.formality === 'auto' && s.domain === 'general') return null;
  return { formality: s.formality, domain: s.domain };
}
