/**
 * Which assistant may see which Notebook entry — ONE rule, used everywhere an
 * assistant reaches the Notebook (list/read/edit tools, save_facts, the
 * context card, the Notebook map tools, forwarding).
 *
 * DEFAULT (no `access` on the entry): an assistant sees
 *   - entries IT made (assistantId);
 *   - entries from the CONVERSATION it is in (roomId);
 *   - entries SHARED with it (access.assistants, or a forward).
 * It does NOT see every other assistant's work by default.
 *
 * `artifact.access` widens or narrows it:
 *   { mode: 'all' }                        every assistant
 *   { mode: 'only', assistants: [ids] }    these assistants (plus the maker
 *                                          and the conversation it came from)
 *   { mode: 'private' }                    only the assistant that made it
 *                                          (you always see everything)
 */
export const ACCESS_MODES = ['default', 'all', 'only', 'private'];

/** Folders, for an entry that inherits its folder's access (set by the app). */
let foldersOf = () => [];
export const configureFolders = (fn) => { foldersOf = fn; };

/**
 * SERVERS (round 36 S14): rooms and servers, so the rule knows where an
 * assistant is working. In a SERVER room an assistant sees that server's
 * Library — only the folders its server settings allow (none listed: all) —
 * and of your own Library only what came from that very room: your Library
 * never leaks into a server. A server's entries are never seen outside it.
 */
let roomOf = () => null;
let serverOf = () => null;
export const configureServerScope = ({ room, server }) => { roomOf = room || roomOf; serverOf = server || serverOf; };

/**
 * An assistant's own PERMISSIONS (round 41 P5 — its editor's Permissions tab):
 * `folders` — Library folders it may always read (and what is in them), on
 * top of the default rule. Empty / absent: the default rule only.
 */
let assistantOf = () => null;
export const configureAssistants = (fn) => { assistantOf = fn || assistantOf; };

/** Is this folder (or one above it) in the list? */
function inFolders(folderId, allowed) {
  if (!folderId) return false;
  const all = foldersOf() || [];
  const ok = new Set(allowed);
  for (let f = folderId, n = 0; f && n < 30; n++) {
    if (ok.has(f)) return true;
    f = all.find(x => x.id === f)?.parentId || null;
  }
  return false;
}

export function canAccess(artifact, { assistantId = null, roomId = null } = {}) {
  // A published app only being looked at (round 44 R7) is not yours yet: no assistant sees it.
  if (artifact?.previewing && assistantId) return false;
  if (!artifact) return false;
  if (!assistantId) return true;                         // you, not an assistant
  const roomServer = roomId ? (roomOf(roomId)?.serverId || null) : null;
  if (artifact.serverId) {
    if (artifact.serverId !== roomServer) return false;
    // From this very room (attached here, written here): always — also from
    // the Library, not only from the conversation (round 42 A9).
    if (roomId && artifact.roomId === roomId) return true;
    const a = (serverOf(roomServer)?.assistants || []).find(x => x.id === assistantId);
    return !Array.isArray(a?.folders) || inFolders(artifact.folderId, a.folders);
  }
  if (roomServer) return !!roomId && artifact.roomId === roomId;
  const own = artifact.access || {};
  const mine = artifact.assistantId && artifact.assistantId === assistantId;
  // An EXPLICIT choice on the entry decides (all / only / private)…
  const explicit = own.mode === 'all' || own.mode === 'only' || own.mode === 'private';
  // …otherwise it follows its FOLDER (a folder's permissions cover what's in
  // it) — and assistants granted this entry one by one (a forward) keep it.
  const folder = !explicit && artifact.folderId ? (foldersOf() || []).find(f => f.id === artifact.folderId) : null;
  const a = explicit ? own : (folder?.access || own);
  if ((own.assistants || []).includes(assistantId)) return true;
  if (a.mode === 'private') return !!mine;
  const granted = assistantOf(assistantId)?.folders;
  if (Array.isArray(granted) && granted.length && inFolders(artifact.folderId, granted)) return true;
  if (mine) return true;
  if (a.mode === 'all') return true;
  if ((a.assistants || []).includes(assistantId)) return true;
  return !!roomId && artifact.roomId === roomId;
}

/** Grant one assistant access (a forward, or "share with"), keeping the mode. */
export function withAccessFor(artifact, assistantId) {
  const a = artifact.access || { mode: 'default' };
  if (a.mode === 'all') return a;
  const list = new Set(a.assistants || []);
  list.add(assistantId);
  return { mode: a.mode === 'private' ? 'only' : (a.mode || 'default'), assistants: [...list] };
}

/** In words, for the entry's info and the access sheet. */
export function describeAccess(artifact, assistants = []) {
  const a = artifact?.access || {};
  const names = (a.assistants || []).map(id => assistants.find(x => x.id === id)?.name).filter(Boolean);
  if (a.mode === 'all') return 'Every assistant';
  if (a.mode === 'private') return 'Only the assistant that made it';
  const base = 'The assistant that made it and the conversation it came from';
  return names.length ? `${base}, plus ${names.join(', ')}` : base;
}
