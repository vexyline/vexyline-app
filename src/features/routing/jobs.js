/**
 * THE JOBS AND WHO CAN DO THEM (round 133 — "we really need enhanced routing and it also need to have the
 * same visual logic for server assistant and normal assistant … fallback for any routing").
 *
 * One catalogue for every Routing screen: the app's (Settings → Routing), an assistant's on this device,
 * a server's and a server assistant's. Each job has an ORDER: the first does it, the next ones when it
 * fails or can't be reached. Pure (tested): who can do a job is read from the connections.
 */
import { getPreset, isSearchKind, taskModel, isTaskOnlyModel } from '../../services/llm/types';
import { PLATFORM } from '../../platform/capabilities';

/**
 * id, icon, the label key, and where the job exists:
 *   app        Settings → Routing (this device)
 *   assistant  an assistant on this device (its own order, else the app's)
 *   server     a server and its assistants — only what the host does itself (its translation, speech and
 *              embeddings were stored but never used: not offered). Machines are chosen per assistant.
 * `one`: a single choice (the Library's index is made by ONE model).
 */
export const JOBS = [
  { id: 'chat', icon: 'message-square', label: (t) => t('settings.roles.chat', 'Assistant replies'), app: true, server: true },
  { id: 'search', icon: 'globe', label: (t) => t('settings.roles.search', 'Web search'), app: true, assistant: true, server: true },
  { id: 'vision', icon: 'eye', label: (t) => t('settings.roles.vision', 'Seeing images'), app: true, assistant: true, server: true },
  { id: 'image', icon: 'image', label: (t) => t('settings.roles.image', 'Image generation'), app: true, assistant: true, server: true },
  { id: 'translate', icon: 'repeat', label: (t) => t('settings.roles.translate', 'Translation'), app: true, assistant: true },
  { id: 'tts', icon: 'volume-2', label: (t) => t('settings.roles.tts', 'Text to speech'), app: true, assistant: true },
  // Round 138: an assistant can have its own Speech to text too (its voice messages, its calls' words).
  { id: 'stt', icon: 'mic', label: (t) => t('settings.roles.stt', 'Speech to text'), app: true, assistant: true },
  { id: 'intent', icon: 'compass', label: (t) => t('routing.job.background', 'Notes and summaries'), app: true, assistant: true },
  { id: 'embed', icon: 'layers', label: (t) => t('settings.roles.embed', 'Embeddings (search)'), app: true, one: true },
];

export const jobsFor = (where) => JOBS.filter(j => j[where]);
export const jobById = (id) => JOBS.find(j => j.id === id) || null;
export const jobLabel = (job, t) => (job ? job.label(t) : '');

/** What the job is for — one line under its name in the order sheet. */
export const JOB_HINTS = {
  chat: (t) => t('routing.hint.chat', 'Answers in rooms when an assistant has no models of its own'),
  search: (t) => t('routing.hint.search', 'Looks things up on the web'),
  vision: (t) => t('routing.hint.vision', 'Looks at photos and pictures people send'),
  image: (t) => t('routing.hint.image', 'Makes pictures when asked'),
  translate: (t) => t('routing.hint.translate', 'Translates messages in rooms'),
  tts: (t) => t('routing.hint.tts', 'Reads replies aloud'),
  stt: (t) => t('routing.hint.stt', 'Writes down voice messages and dictation'),
  intent: (t) => t('routing.hint.intent', 'Writes its notes and condenses long conversations — background work, a small model is enough'),
  embed: (t) => t('routing.hint.embed', 'Finds documents and Library entries by meaning — one model, the index is made with it'),
};

const nameOf = (c) => c?.label || getPreset(c?.kind)?.label || c?.kind || '?';

/** Can this device connection do the job? (The device itself is a separate choice: `deviceChoice`.) */
export function canDoJob(job, c) {
  if (!c || c.id === 'local' || c.kind === 'runner') return false;
  switch (job) {
    case 'search': return isSearchKind(c.kind) && c.kind !== 'wikipedia';
    case 'image': return !isSearchKind(c.kind) && !!taskModel(c, 'image');
    case 'tts': return !isSearchKind(c.kind) && !!taskModel(c, 'tts');
    case 'stt': return !isSearchKind(c.kind) && !!taskModel(c, 'stt');
    case 'embed': return !isSearchKind(c.kind) && !!c.embedModel;
    default: return !isSearchKind(c.kind) && !isTaskOnlyModel(c.model);   // chat, vision, translate, intent
  }
}

/** The detail line of a connection for a job (its model for it). */
export function detailFor(job, c) {
  if (!c) return '';
  if (job === 'image') return taskModel(c, 'image') || '';
  if (job === 'tts') return `${taskModel(c, 'tts') || ''}${c.ttsVoice ? ` · ${c.ttsVoice}` : ''}`;
  if (job === 'stt') return taskModel(c, 'stt') || '';
  if (job === 'embed') return c.embedModel || '';
  if (job === 'search') return getPreset(c.kind)?.label || '';
  return c.model || '';
}

/**
 * What "this device" means for a job when nothing else is chosen (null: nothing — e.g. no pictures).
 * Round 178: said as it is on each platform — a browser has no on-device model and no phone (its
 * speech recognition and voices are the browser's), and the desktop app runs GGUF models.
 */
export function deviceChoice(job, t, platform = PLATFORM) {
  const browser = platform === 'web', computer = platform === 'desktop';
  switch (job) {
    case 'search': return t('settings.providers.wikipedia', 'Wikipedia (built in)');
    case 'image': return null;
    case 'tts':
      if (browser) return t('settings.providers.browserVoices', 'This browser\'s voices');
      if (computer) return t('settings.providers.computerVoices', 'This computer\'s voices');
      return t('settings.providers.deviceVoice', 'On-device voice');
    case 'stt':
      if (browser) return t('settings.providers.browserRecognition', 'This browser\'s speech recognition');
      // The desktop app's web view has no speech recognition of its own: a provider writes it down.
      if (computer) return t('settings.providers.noLocalModel', 'None yet: choose a provider');
      return t('settings.providers.deviceRecognition', 'The phone\'s speech recognition');
    case 'embed': return t('settings.embed.onDevice', 'On this device');
    default:
      if (browser) return t('settings.providers.noLocalModel', 'None yet: choose a provider');
      if (computer) return t('settings.providers.computerModel', 'A GGUF model on this computer');
      return t('settings.providers.localModel', 'Active on-device model');
  }
}

/** The choices for a job on this device: [{ id, label, meta }]. Pure over the list. */
export function deviceOptions(job, connections = []) {
  return connections.filter(c => canDoJob(job, c)).map(c => ({ id: c.id, label: nameOf(c), meta: detailFor(job, c) }));
}

/** The choices for a job on a server: providers × their models ("<provider>\u0000<model>"). */
export function serverOptions(job, providers = []) {
  const out = [];
  for (const p of providers) {
    if (job === 'search') { if (p.search) out.push({ id: `${p.id}\u0000`, label: p.name, meta: getPreset(p.kind)?.label || p.kind || '' }); continue; }
    if (p.search || p.kind === 'runner') continue;
    const models = (p.models || []).length ? p.models : [''];
    for (const m of models) out.push({ id: `${p.id}\u0000${m}`, label: p.name, meta: m });
  }
  return out;
}

/** Names of an order, for one line: "A → B → C". */
export const chainText = (names) => names.filter(Boolean).join(' → ');

/** Move one step of an order (pure). */
export function moveStep(ids, i, by) {
  const j = i + by;
  if (i < 0 || j < 0 || i >= ids.length || j >= ids.length) return ids;
  const out = ids.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** The most steps a job keeps: the first and up to `max - 1` fallbacks (one for single-choice jobs). */
export const maxSteps = (job, where = 'app') => (jobById(job)?.one ? 1 : where === 'server' ? 3 : 4);
