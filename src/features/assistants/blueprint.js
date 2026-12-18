import { t as tx } from '../../i18n';
import { suggestSkills, skillById } from '../../services/skills';
/**
 * The blueprint is the single source of truth for an assistant.
 *
 *   user's one prompt ──generate──▶ blueprint ──compile──▶ systemPrompt
 *                                              └─compile──▶ memoryFocus (note categories)
 *
 * The user (or the generator) only ever writes the ROLE-SPECIFIC parts:
 * persona, goals, style, boundaries, what to track. Everything structural —
 * section order, kind rules, base rules — is added here, so every assistant
 * gets the same guarantees no matter how it was written.
 *
 * `normalizeBlueprint` is the only way data enters: it clamps lengths, drops
 * unknown enum values and fills defaults, so a sloppy model answer can't
 * produce a broken assistant.
 */
import { KINDS, KIND_IDS, AVATAR_ICONS, AVATAR_COLORS, kindOf } from './kinds';
import { BASE_RULES, STRATEGY_IDS } from './rules';

export const BLUEPRINT_VERSION = 1;

const LENGTHS = ['short', 'medium', 'long'];
const LIMIT = {
  name: 40, description: 100, persona: 4000, item: 160, goals: 6, boundaries: 6,
  tracks: 6, starters: 3, greeting: 300, prompt: 2000,
};

const line = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const block = (v, max) => (typeof v === 'string'
  ? v.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max)
  : '');
const list = (v, n, max = LIMIT.item) => (Array.isArray(v) ? v : [])
  .map(x => line(x, max)).filter(Boolean).slice(0, n);
const slug = (v) => line(v, 40).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

function tracksOf(v) {
  const seen = new Set();
  const out = [];
  (Array.isArray(v) ? v : []).forEach((raw, i) => {
    const tr = typeof raw === 'string' ? { label: raw } : (raw || {});
    const label = line(tr.label || tr.key, 60);
    if (!label) return;
    const key = slug(tr.key || label) || `track_${i + 1}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ key, label, hint: line(tr.hint, LIMIT.item) });
  });
  return out.slice(0, LIMIT.tracks);
}

function languageOf(v) {
  const s = line(v, 40);
  // "match", "same as user", "user's language" all mean: follow the user.
  return /match|same|user|auto/i.test(s) ? '' : s;
}

export function colorFor(seed = '') {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

export function normalizeBlueprint(raw = {}) {
  const kind = KIND_IDS.includes(raw.kind) ? raw.kind : 'assistant';
  const k = KINDS[kind];
  const name = line(raw.name, LIMIT.name) || k.label;
  const style = raw.style || {};
  const knowledge = raw.knowledge || {};
  return {
    version: BLUEPRINT_VERSION,
    kind,
    name,
    description: line(raw.description, LIMIT.description),
    avatarIcon: AVATAR_ICONS.includes(raw.avatarIcon) ? raw.avatarIcon : k.icon,
    // A preset or a colour of its own (round 42 U3: the custom circle).
    avatarColor: AVATAR_COLORS.includes(raw.avatarColor) || /^#[0-9a-fA-F]{6}$/.test(String(raw.avatarColor || '')) ? raw.avatarColor : colorFor(name),
    // A photo chosen in the editor: a file in the app's own storage.
    avatarUri: typeof raw.avatarUri === 'string' && /^file:/.test(raw.avatarUri) ? raw.avatarUri : null,
    // Its header picture (round 42 U3) — resized on this phone (services/media/prepareImage).
    bannerUri: typeof raw.bannerUri === 'string' && /^file:/.test(raw.bannerUri) ? raw.bannerUri : null,
    // Skills (services/skills): kept if chosen; on a NEW blueprint (none
    // chosen yet) the ones that fit its persona and goals are suggested.
    skills: Array.isArray(raw.skills) ? raw.skills.filter(id => skillById(id)) : suggestSkills(raw),
    persona: block(raw.persona, LIMIT.persona) || `You are ${name}.`,
    goals: list(raw.goals, LIMIT.goals),
    style: {
      tone: line(style.tone, 80),
      length: LENGTHS.includes(style.length) ? style.length : 'medium',
      language: languageOf(style.language),
    },
    boundaries: list(raw.boundaries, LIMIT.boundaries),
    tracks: tracksOf(raw.tracks),
    contextStrategy: STRATEGY_IDS.includes(raw.contextStrategy) ? raw.contextStrategy : k.strategy,
    knowledge: {
      useOwnArtifacts: knowledge.useOwnArtifacts !== false,
      // Knows it lives in Vexyline and may look the app up on demand (app_help).
      appHelp: knowledge.appHelp !== false,
      corpora: list(knowledge.corpora, 5, 40),
      artifactIds: list(knowledge.artifactIds, 50, 80),
    },
    greeting: line(raw.greeting, LIMIT.greeting),
    starters: list(raw.starters, LIMIT.starters, 80),
    sourcePrompt: block(raw.sourcePrompt, LIMIT.prompt),
  };
}

// ── Compilation ─────────────────────────────────────────────────────────────

const LENGTH_RULE = {
  short: 'Keep replies short: a few sentences unless the user asks for more.',
  medium: 'Keep replies focused; go longer only when the question needs it.',
  long: 'Detailed answers are welcome when they help.',
};

const bullets = (title, items) => (items.length
  ? `${title}\n${items.map(i => `- ${i}`).join('\n')}`
  : null);

export function compileSystemPrompt(bp) {
  const k = kindOf(bp.kind);
  const style = [
    bp.style.tone && `Tone: ${bp.style.tone}.`,
    LENGTH_RULE[bp.style.length],
    bp.style.language && `Speak ${bp.style.language} by default; switch only if the user asks.`,
  ].filter(Boolean);

  return [
    bp.persona,
    bullets('You help with:', bp.goals),
    bullets('How you answer:', style),
    bullets('In this role:', bp.boundaries),
    bullets('Always:', [...k.rules, ...BASE_RULES]),
  ].filter(Boolean).join('\n\n');
}

/** The note-taking instruction, kept in the legacy `memoryFocus` field. */
export function compileMemoryFocus(bp) {
  if (!bp.tracks.length) return null;
  return bp.tracks.map(tr => (tr.hint ? `${tr.label}: ${tr.hint}` : tr.label)).join('; ');
}

// ── Reading assistants (new and legacy) ─────────────────────────────────────

export function blueprintFromLegacy(a = {}) {
  return normalizeBlueprint({
    kind: 'assistant',
    name: a.name,
    description: a.description,
    avatarIcon: a.avatarIcon,
    avatarColor: a.avatarColor,
    persona: a.systemPrompt,
    contextStrategy: a.contextStrategy,
    tracks: a.memoryFocus ? [{ key: 'focus', label: tx('assistant.ui.blueprint.whatItTracks', 'What it tracks'), hint: a.memoryFocus }] : [],
    knowledge: a.knowledge,
  });
}

const bpCache = new WeakMap();
const promptCache = new WeakMap();

/** Always returns a normalized blueprint, whatever shape the record is in. */
export function blueprintOf(assistant) {
  if (!assistant) return null;
  const raw = assistant.blueprint;
  if (!raw || typeof raw !== 'object') return blueprintFromLegacy(assistant);
  let bp = bpCache.get(raw);
  if (!bp) { bp = normalizeBlueprint(raw); bpCache.set(raw, bp); }
  return bp;
}

/** What actually goes into the system slot. Compiled per run, cached per blueprint. */
export function systemPromptFor(assistant) {
  if (!assistant) return '';
  const raw = assistant.blueprint;
  if (!raw || typeof raw !== 'object') return assistant.systemPrompt || '';
  let p = promptCache.get(raw);
  if (!p) { p = compileSystemPrompt(blueprintOf(assistant)); promptCache.set(raw, p); }
  return p;
}

// ── Offline fallback ────────────────────────────────────────────────────────

const HINTS = [
  {
    kind: 'tutor',
    re: /\b(tutor|teacher|teach|learn|lesson|practi[cs]e|language|grammar|vocab\w*|spanish|english|french|german|italian|portuguese|math\w*|exam|profesor|maestr[oa])\b/i,
    tracks: [
      { key: 'level', get label() { return tx('assistant.ui.blueprint.level', 'Level'); }, get hint() { return tx('assistant.ui.blueprint.currentLevelAndHowIt', 'current level and how it is changing'); } },
      { key: 'weak_spots', get label() { return tx('assistant.ui.blueprint.weakSpots', 'Weak spots'); }, get hint() { return tx('assistant.ui.blueprint.mistakesThatRepeatTopicsThey', 'mistakes that repeat, topics they avoid'); } },
      { key: 'progress', get label() { return tx('assistant.ui.blueprint.progress', 'Progress'); }, get hint() { return tx('assistant.ui.blueprint.whatTheyCoveredAndGot', 'what they covered and got right'); } },
    ],
  },
  {
    kind: 'coach',
    re: /\b(coach|fitness|workout|gym|diet|nutrition\w*|meals?|calories?|habits?|sleep|running|training|productivity)\b/i,
    tracks: [
      { key: 'goals', get label() { return tx('assistant.ui.blueprint.goals', 'Goals'); }, get hint() { return tx('assistant.ui.blueprint.whatTheyWantToAchieve', 'what they want to achieve and by when'); } },
      { key: 'routine', get label() { return tx('assistant.ui.blueprint.routine', 'Routine'); }, get hint() { return tx('assistant.ui.blueprint.whatTheyDoDayTo', 'what they do day to day, constraints'); } },
      { key: 'progress', get label() { return tx('assistant.ui.blueprint.progress', 'Progress'); }, get hint() { return tx('assistant.ui.blueprint.winsSetbacksNumbersTheyReport', 'wins, setbacks, numbers they report'); } },
    ],
  },
  {
    kind: 'character',
    re: /\b(role ?play|rp|character|story|dungeon|adventure|npc|fantasy|villain|detective|campaign)\b/i,
    tracks: [
      { key: 'story', get label() { return tx('assistant.ui.blueprint.storySoFar', 'Story so far'); }, get hint() { return tx('assistant.ui.blueprint.keyEventsAndOpenThreads', 'key events and open threads'); } },
      { key: 'user_character', get label() { return tx('assistant.ui.blueprint.userSCharacter', 'User\'s character'); }, get hint() { return tx('assistant.ui.blueprint.nameTraitsWhatTheyCarry', 'name, traits, what they carry'); } },
    ],
  },
  {
    kind: 'companion',
    re: /\b(companion|friend|buddy|girlfriend|boyfriend|partner|someone to talk|talk to)\b/i,
    tracks: [
      { key: 'life', get label() { return tx('assistant.ui.blueprint.theirLife', 'Their life'); }, get hint() { return tx('assistant.ui.blueprint.peopleWorkPlansTheyMention', 'people, work, plans they mention'); } },
      { key: 'preferences', get label() { return tx('assistant.ui.blueprint.likesAndDislikes', 'Likes and dislikes'); }, get hint() { return tx('assistant.ui.blueprint.thingsTheyEnjoyOrAvoid', 'things they enjoy or avoid'); } },
      { key: 'mood', get label() { return tx('assistant.ui.blueprint.howTheyHaveBeen', 'How they have been'); }, get hint() { return tx('assistant.ui.blueprint.recentMoodAndWhatCaused', 'recent mood and what caused it'); } },
    ],
  },
];

const NAME_RE = /(?:named|called|llamad[oa]|nomm[ée]e?)\s+["'“]?([^\s"'”,.!?]{2,30})/i;

/** Keyword-based blueprint, used when no model can produce JSON. */
export function heuristicBlueprint(prompt = '') {
  const hint = HINTS.find(h => h.re.test(prompt));
  const kind = hint?.kind || 'assistant';
  const name = NAME_RE.exec(prompt)?.[1] || kindOf(kind).label;
  return normalizeBlueprint({
    kind,
    name,
    description: line(prompt, 100),
    persona: `You are ${name}. The user who created you described you like this: "${line(prompt, 1200)}". Act that way consistently.`,
    tracks: hint?.tracks || [],
    sourcePrompt: prompt,
  });
}

// ── Review: what the user should look at ────────────────────────────────────

/**
 * What is missing or worth checking in a design. Computed from the CURRENT
 * blueprint (so an item disappears as soon as the user fills the field) plus
 * facts only the generation knew (`raw`: the model's own answer before
 * normalisation filled defaults).
 *
 * → [{ field, level: 'missing' | 'check', message }]
 *   field matches a BlueprintEditor section, which shows a marker.
 */
export function reviewBlueprint(bp, { raw = null, source = null } = {}) {
  if (!bp) return [];
  const out = [];
  const k = kindOf(bp.kind);
  const add = (field, level, message) => out.push({ field, level, message });

  if (!bp.name?.trim() || (raw && !line(raw.name, LIMIT.name))) {
    add('name', 'missing', 'Give it a name.');
  }
  if (!bp.description?.trim()) add('description', 'missing', 'Add the one line shown in the list.');
  const persona = (bp.persona || '').trim();
  if (!persona || persona === `You are ${bp.name}.` || persona.length < 40) {
    add('persona', 'missing', 'Describe its personality: who it is and how it treats you.');
  }
  if (!bp.goals?.length) add('goals', 'missing', 'List what it helps with.');
  if (!bp.style?.tone?.trim()) add('style', 'check', 'No tone set; it will use a neutral one.');
  if (!bp.tracks?.length && k.strategy === 'persistent') {
    add('tracks', 'check', `A ${k.label.toLowerCase()} usually keeps notes about you; this one keeps none.`);
  }
  if (!bp.greeting?.trim()) add('greeting', 'check', 'No greeting; conversations start empty.');
  if (raw) {
    if (raw.kind && !KIND_IDS.includes(raw.kind)) add('kind', 'check', `Kind "${line(raw.kind, 30)}" wasn't recognised; set to ${k.label}.`);
    if (raw.contextStrategy && !STRATEGY_IDS.includes(raw.contextStrategy)) add('strategy', 'check', 'Memory setting wasn\'t recognised; the default for this kind was used.');
    if (raw.avatarIcon && !AVATAR_ICONS.includes(raw.avatarIcon)) add('look', 'check', 'Picture wasn\'t recognised; a default was used.');
  }
  if (source === 'heuristic') add('all', 'check', 'Set up from keywords, not by a model: read every field.');
  return out;
}

export const reviewFields = (items) => new Set(items.map(i => i.field));
