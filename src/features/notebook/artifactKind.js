import { t as tx } from '../../i18n';
const FALLBACK = { icon: 'file', tone: 'muted', layout: 'prose' };

/**
 * Tone → colour. `info` and `warning` may not exist on every theme, so each
 * falls back down a chain rather than rendering `undefined` (which React
 * Native silently turns into black).
 */
function toneColor(tone, theme) {
  const c = theme.colors;
  switch (tone) {
    case 'llm':     return c.llm || c.accent;
    case 'accent':  return c.accent;
    case 'warning': return c.warning || c.accent;
    case 'info':    return c.info || c.accentDim || c.accent;
    case 'muted':   return c.textSecondary;
    default:        return c.textSecondary;
  }
}

/**
 * `family` groups types in the filter sheet. `layout` picks a renderer. A
 * layout without a renderer yet must fall back to prose with degraded=true
 * in resolveRenderer, so a new type can ship before its viewer does.
 */
const KINDS = {
  // Text the system wrote
  note:       { icon: 'edit-3',      tone: 'accent',  layout: 'prose',    family: 'text'   },
  summary:    { icon: 'align-left',  tone: 'llm',     layout: 'prose',    family: 'text'   },
  report:     { icon: 'compass',     tone: 'llm',     layout: 'report',   family: 'text'   }, // investigation output, with sources
  transcript: { icon: 'list',        tone: 'muted',   layout: 'prose',    family: 'text'   },
  // Things brought in and processed (pdf, docx, web page)
  document:   { icon: 'file-text',   tone: 'info',    layout: 'document', family: 'source' },
  workflow:   { icon: 'play-circle', tone: 'accent',  layout: 'document', family: 'text'   }, // a saved routine (services/workflows), Markdown
  skill:      { icon: 'award',       tone: 'accent',  layout: 'prose',    family: 'text' },   // Markdown in `content` (round 36 K2: 'document' expected a file)
  workspace:  { icon: 'folder',      tone: 'info',    layout: 'document', family: 'source' }, // an imported project (services/workspace); its panel browses the files
  // Media
  audio:      { icon: 'headphones',  tone: 'accent',  layout: 'audio',    family: 'media'  },
  image:      { icon: 'image',       tone: 'warning', layout: 'image',    family: 'media'  },
  video:      { icon: 'film',        tone: 'warning', layout: 'video',    family: 'media'  },
  app:        { icon: 'layout',      tone: 'accent',  layout: 'app',      family: 'text'   }, // HTML / React, runs in a web view
  model3d:    { icon: 'box',         tone: 'info',    layout: 'model3d',  family: 'media'  }, // round 79: a 3D model (file or scene), Three.js viewer
  // Study
  vocabulary: { icon: 'book-open',   tone: 'warning', layout: 'words',    family: 'study'  },
  quiz:       { icon: 'help-circle', tone: 'info',    layout: 'quiz',     family: 'study'  },
};

export const ARTIFACT_TYPES = Object.keys(KINDS);

// Stored values from before the rename. Normalised on read so nothing needs migrating.
const ALIASES = { notes: 'note' };
export const normalizeType = (t) => ALIASES[t] || t;

export const FAMILIES = ['text', 'source', 'media', 'study'];

export function artifactKind(type, theme) {
  const k = KINDS[normalizeType(type)] || FALLBACK;
  return { ...k, color: toneColor(k.tone, theme) };
}

export const typeKey = (type) => `notebook.types.${normalizeType(type)}`;

/** A type's name — literal keys, so every one is in the locale files. */
export function typeLabel(type) {
  const t = normalizeType(type);
  const names = {
    get document() { return tx('notebook.types.document', 'Document'); },
    get report() { return tx('notebook.types.report', 'Report'); },
    get summary() { return tx('notebook.types.summary', 'Summary'); },
    get note() { return tx('notebook.types.note', 'Note'); },
    get audio() { return tx('notebook.types.audio', 'Audio'); },
    get image() { return tx('notebook.types.image', 'Image'); },
    get transcript() { return tx('notebook.types.transcript', 'Transcript'); },
    get workflow() { return tx('notebook.types.workflow', 'Workflow'); },
    get workspace() { return tx('notebook.types.workspace', 'Workspace'); },
    get skill() { return tx('notebook.types.skill', 'Skill'); },
    get code() { return tx('notebook.types.code', 'Code'); },
    get table() { return tx('notebook.types.table', 'Table'); },
    get research() { return tx('notebook.types.research', 'Research'); },
    get video() { return tx('notebook.types.video', 'Video'); },
    get app() { return tx('notebook.types.app', 'App'); },
    get model3d() { return tx('notebook.types.model3d', '3D model'); },
    get vocabulary() { return tx('notebook.types.vocabulary', 'Vocabulary'); },
    get quiz() { return tx('notebook.types.quiz', 'Quiz'); },
  };
  return names[t] || t.charAt(0).toUpperCase() + t.slice(1);
}
