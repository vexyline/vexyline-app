/**
 * A PROJECT'S HISTORY (round 161) — what the host keeps of every change to a project in a server's
 * Library (round 160, server history.rs): one step per reply of an assistant or editing session of a
 * person, branches changed apart from the live project, merges line by line.
 *
 *   loadHistory(server, entryId, branch?, before?)   snb.history → { title, branch, commits, more, branches, canEdit } (60 a page; before: older than that commit — round 165)
 *   loadChange(server, entryId, {from,to,path})  snb.diff → files with their changed lines
 *   restoreVersion(server, entryId, commit, path?)  snb.revert — a new change: nothing is lost
 *   undoChange(server, entryId, commit)     snb.undo — what ONE change did, taken back; later ones stay (round 162)
 *   mergeBranch(server, entryId, branch, {prefer, deleteBranch})  snb.merge → merged | conflicts
 *   deleteBranch(server, entryId, branch)   snb.branch.delete
 *
 * Reading needs the right to read the server's Library; restoring and merging, to change it — the
 * host checks both. The pure helpers below are what the screens show (tested).
 */
import { connectionOf } from './instances';

function conn(server) {
  const c = server?.instanceId ? connectionOf(server.instanceId) : null;
  if (!c) { const e = new Error('offline'); e.key = 'history.offline'; throw e; }
  return c;
}
const pick = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

export const loadHistory = (server, id, branch = null, before = null) => conn(server).request('snb.history', pick({ server: server.id, id, branch, before }));
export const loadChange = (server, id, { from, to, path } = {}) => conn(server).request('snb.diff', pick({ server: server.id, id, from, to, path }));
export const restoreVersion = (server, id, commit, path = null) => conn(server).request('snb.revert', pick({ server: server.id, id, commit, path }));
export const undoChange = (server, id, commit) => conn(server).request('snb.undo', { server: server.id, id, commit });
export const mergeBranch = (server, id, branch, { prefer = null, deleteBranch = false } = {}) => conn(server).request('snb.merge', pick({ server: server.id, id, branch, prefer, deleteBranch: deleteBranch || undefined }));
export const deleteBranch = (server, id, branch) => conn(server).request('snb.branch.delete', { server: server.id, id, branch });

/** A step's mark on the timeline: its icon and colour token. Pure — tested. */
export const MARKS = {
  assistant: { icon: 'cpu', tone: 'llm' },
  person: { icon: 'user', tone: 'online' },
  merge: { icon: 'git-merge', tone: 'accent' },
  restore: { icon: 'rotate-ccw', tone: 'warning' },
  undo: { icon: 'corner-up-left', tone: 'warning' },
  checkpoint: { icon: 'flag', tone: 'accent' },
  start: { icon: 'circle', tone: 'textGhost' },
};

/** What kind of step a commit is, for its mark on the timeline. Pure — tested. */
export function kindOf(c) {
  if (!c) return 'change';
  if (c.merged) return 'merge';
  if (/^Restored /.test(c.message || '')) return 'restore';
  if (/^Undid c_/.test(c.message || '')) return 'undo';
  if (!c.author && !c.assistant) return 'start';
  if (c.named && c.message && !/^(Merged|Brought in|As it was|Changes made while)/.test(c.message)) return 'checkpoint';
  return c.assistant ? 'assistant' : 'person';
}

/**
 * A commit's title in the person's words: its name when it has one (the host's own names translated),
 * otherwise which files changed. Pure — tested.
 */
export function titleOf(c, t) {
  const m = c?.message || '';
  let x;
  if ((x = m.match(/^Restored (.+) to (c_\w+)$/))) {
    return x[1] === 'the project' ? t('history.title.restoredAll', 'Brought back an earlier version') : t('history.title.restoredFile', 'Brought back {{file}}', { file: x[1] });
  }
  if (/^Undid c_\w+$/.test(m)) return t('history.title.undid', 'Took back a change');
  if ((x = m.match(/^Merged the branch (.+)$/))) return t('history.title.merged', 'Merged “{{branch}}”', { branch: x[1] });
  if (m === "Brought in the live project's changes") return t('history.title.broughtIn', 'Brought in the live changes');
  if (m === 'As it was before history was kept') return t('history.title.start', 'Where the history starts');
  if (m === 'Changes made while history was not kept') return t('history.title.untracked', 'Changes saved meanwhile');
  if (m) return m;
  const names = (c?.paths || []).map(p => p.replace(/^[+~-]/, ''));
  const total = (c?.added || 0) + (c?.changed || 0) + (c?.removed || 0);
  if (!total) return t('history.title.none', 'No file changes');
  const shown = names.slice(0, 2).join(', ');
  return total > 2 ? t('history.title.filesMore', '{{files}} and {{n}} more', { files: shown, n: total - 2 }) : shown;
}

/** Who made it: "Vera for Ana", "Ana", "Vera". Pure — tested. */
export function whoOf(c, t) {
  const a = c?.assistantName || null;
  const p = c?.authorName || null;
  if (a && p) return t('history.who.for', '{{assistant}} for {{person}}', { assistant: a, person: p });
  return a || p || t('history.who.nobody', 'Before history');
}

/** "just now", "5 min ago", "3 h ago", "2 d ago", or the date. Pure — tested. */
export function agoOf(iso, t, now = Date.now()) {
  const at = Date.parse(iso || '');
  if (!Number.isFinite(at)) return '';
  const s = Math.max(0, (now - at) / 1000);
  if (s < 60) return t('history.justNow', 'just now');
  if (s < 3600) return t('agents.ago.min', '{{n}} min ago', { n: Math.round(s / 60) });
  if (s < 86400) return t('agents.ago.h', '{{n}} h ago', { n: Math.round(s / 3600) });
  if (s < 7 * 86400) return t('agents.ago.d', '{{n}} d ago', { n: Math.round(s / 86400) });
  return new Date(at).toLocaleDateString();
}

/** Round 163: which changes were taken back, and by which change: Map(id → the undoing commit). Walked oldest
 *  first, so an undo that is itself undone brings its change back (it leaves the map). Pure — tested. */
export function undoneBy(commits) {
  const out = new Map();
  const target = (c) => /^Undid (c_\w+)$/.exec(c?.message || '')?.[1] || null;
  const byId = new Map((commits || []).map(c => [c.id, c]));
  for (const c of [...(commits || [])].reverse()) {
    const x = target(c);
    if (!x) continue;
    out.set(x, c);
    const y = target(byId.get(x));
    if (y) out.delete(y);
  }
  return out;
}

/** The commits in days, newest first: [{ key, label, commits }]. Pure — tested. */
export function byDay(commits, t, now = new Date()) {
  const day = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const today = day(now);
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const yesterday = day(y);
  const out = [];
  for (const c of commits || []) {
    const d = new Date(c.updatedAt || c.createdAt || 0);
    const k = Number.isNaN(d.getTime()) ? 'unknown' : day(d);
    let g = out[out.length - 1];
    if (!g || g.key !== k) {
      const label = k === today ? t('history.today', 'Today') : k === yesterday ? t('history.yesterday', 'Yesterday') : (k === 'unknown' ? '' : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }));
      g = { key: k, label, commits: [] };
      out.push(g);
    }
    g.commits.push(c);
  }
  return out;
}

/** A conflict of a merge said in the person's words. Pure — tested. */
export function clashText(c, t) {
  switch (c?.kind) {
    case 'lines': return t('history.clash.lines', 'Both changed the same lines (line {{line}})', { line: c.line });
    case 'deletedOnMain': return t('history.clash.deletedLive', 'Deleted in the live project, changed on the branch');
    case 'deletedOnBranch': return t('history.clash.deletedBranch', 'Changed in the live project, deleted on the branch');
    default: return t('history.clash.notText', 'Both changed it, and it is not text');
  }
}

/** The host's refusal, or ours, in the person's words. */
export function historyError(e, t) {
  if (e?.key === 'history.offline') return t('history.offline', 'The server is not connected — open it and try again.');
  try { return require('./protocol').serverText(e); } catch { return String(e?.message || e); }   // eslint-disable-line global-require
}
