import { t as tx } from '../../i18n';
import { typeLabel } from './artifactKind';
const whenLabel = (v, fallback) => ({ today: tx('notebook.filter.when.today', 'Today'), week: tx('notebook.filter.when.week', 'This week'), month: tx('notebook.filter.when.month', 'This month'), older: tx('notebook.filter.when.older', 'Older') }[v] || fallback);
/**
 * Notebook filters as facets.
 *
 * Adding a filter (room, date, origin) is one entry in FILTERS. The sheet and
 * the active chips are generic over this list. Options come from the
 * artifacts that exist, so a filter can never offer a value that yields
 * nothing. Values inside one facet are OR'd; facets are AND'd.
 */
import { ARTIFACT_TYPES, artifactKind, normalizeType } from './artifactKind';

export const NONE = '__none__';

const DAY = 24 * 3600 * 1000;
/** Age bucket of an entry, for the "When" facet. */
export function whenOf(iso, now = Date.now()) {
  const t = Date.parse(iso || '');
  if (Number.isNaN(t)) return 'older';
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  if (t >= today.getTime()) return 'today';
  if (t >= today.getTime() - 6 * DAY) return 'week';
  if (t >= today.getTime() - 29 * DAY) return 'month';
  return 'older';
}
const WHEN = [['today', 'Today', 'sun'], ['week', 'This week', 'calendar'], ['month', 'This month', 'calendar'], ['older', 'Older', 'archive']];

export const FILTERS = [
  {
    id: 'when',
    title: ['notebook.filter.when', 'When'],
    value: (a) => whenOf(a.createdAt),
    options: (values, { tr }) => WHEN
      .filter(([v]) => values.includes(v))
      .map(([v, label, icon]) => ({ value: v, label: whenLabel(v, label), icon })),
  },
  {
    id: 'type',
    title: ['notebook.filter.type', 'Type'],
    value: (a) => normalizeType(a.type),
    options: (values, { theme, tr }) => ARTIFACT_TYPES
      .filter(t => values.includes(t))
      .map((t) => {
        const k = artifactKind(t, theme);
        // Dynamic key: the English name is the fallback ("workspace" → "Workspace").
        return { value: t, label: typeLabel(t), icon: k.icon, color: k.color };
      }),
  },
  {
    id: 'assistant',
    title: ['notebook.filter.assistant', 'Made by'],
    value: (a) => a.assistantId || NONE,
    options: (values, { tr, assistants }) => values
      .map(id => (id === NONE
        ? { value: NONE, label: tr('notebook.filter.you', 'You'), icon: 'user' }
        : {
            value: id,
            label: assistants?.[id]?.name || tr('info.removedAssistant', 'Removed assistant'),
            icon: 'cpu',
            color: assistants?.[id]?.color,
          }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  },
  {
    id: 'room',
    title: ['notebook.filter.room', 'Conversation'],
    value: (a) => a.roomId || NONE,
    options: (values, { tr, rooms }) => values
      .map(id => (id === NONE
        ? { value: NONE, label: tr('notebook.filter.noRoom', 'Not from a room'), icon: 'file' }
        : { value: id, label: rooms?.[id]?.title || tr('notebook.filter.removedRoom', 'Deleted room'), icon: 'message-square' }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  },
];

/** Every facet with its present options and counts, including single-option ones. */
export function buildFacets(artifacts, ctx) {
  return FILTERS.map((f) => {
    const counts = new Map();
    artifacts.forEach((a) => {
      const v = f.value(a);
      counts.set(v, (counts.get(v) || 0) + 1);
    });
    const options = f.options([...counts.keys()], ctx)
      .map(o => ({ ...o, count: counts.get(o.value) || 0 }));
    return { id: f.id, title: ctx.tr(...f.title), options };
  });
}

/**
 * A picked date range: active.range = ['YYYY-MM-DD', 'YYYY-MM-DD'] (from, to —
 * both days included, local time). It sits beside "When" and combines with it
 * and with every other facet.
 */
export const RANGE = 'range';
const dayStart = (ymd) => { const [y, m, d] = String(ymd).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1).getTime(); };
export function inRange(iso, range) {
  if (!range?.length) return true;
  const t = Date.parse(iso || '');
  if (Number.isNaN(t)) return false;
  const [a, b] = [range[0], range[1] || range[0]].sort();
  return t >= dayStart(a) && t < dayStart(b) + DAY;   // the whole last day
}

export function applyFilters(artifacts0, active) {
  // A voice message is not a Library entry (round 78): it lives in its conversation only.
  const artifacts = artifacts0.some(a => a?.voiceNote) ? artifacts0.filter(a => !a?.voiceNote) : artifacts0;
  const on = FILTERS
    .filter(f => active[f.id]?.length)
    .map(f => [f, new Set(active[f.id])]);
  const range = active[RANGE]?.length ? active[RANGE] : null;
  if (!on.length && !range) return artifacts;
  return artifacts.filter(a => (!range || inRange(a.createdAt, range)) && on.every(([f, set]) => set.has(f.value(a))));
}

/**
 * Drops values that no artifact has any more (the last audio was deleted).
 * Without this the list would be empty with no visible chip explaining why.
 * Returns the same object when nothing changed, so it is safe to compare.
 */
export function pruneFilters(active, facets) {
  let changed = false;
  const out = {};
  Object.entries(active).forEach(([id, values]) => {
    if (id === RANGE) { out[id] = values; return; }   // dates are not options of a facet
    const facet = facets.find(f => f.id === id);
    const present = new Set(facet ? facet.options.map(o => o.value) : []);
    const kept = values.filter(v => present.has(v));
    if (kept.length !== values.length) changed = true;
    if (kept.length) out[id] = kept;
  });
  return changed ? out : active;
}

export function toggleValue(active, facetId, value) {
  const cur = active[facetId] || [];
  const next = cur.includes(value) ? cur.filter(v => v !== value) : [...cur, value];
  const out = { ...active, [facetId]: next };
  if (!next.length) delete out[facetId];
  return out;
}

export const activeCount = (active) =>
  Object.entries(active).reduce((n, [id, v]) => n + (id === RANGE ? (v?.length ? 1 : 0) : v.length), 0);
