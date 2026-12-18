/**
 * WHERE AN ASSISTANT'S NEW ENTRY GOES (round 42 A7/A8).
 *
 *   In a SERVER's room: the server's Library (when the person who asked may
 *   add to it — EDIT_NOTEBOOK), never your own; outside: your Library.
 *   `folder` (a name or an id the assistant got from list_folders): an
 *   existing folder of that Library — for a server, one this assistant may
 *   use (its allowed folders, and the folders inside them).
 *
 *   placeFor(ctx, folder?) → { serverId?, folderId?, note? }   note: why the folder was not used
 *   foldersFor(ctx)        → [{ id, name, path }] the folders it may put things in
 */
import { appGetState } from '../appState';
// The same rule as serverSync.can, here without its imports (no cycle into the chat services).
const can = (server, perm) => !!server && (server.isOwner || (server.perms || []).includes('ADMINISTRATOR') || (server.perms || []).includes(perm));

const roomOf = (ctx) => (appGetState()?.rooms?.rooms || []).find(r => r.id === ctx?.roomId) || null;
const serverOfRoom = (room) => (room?.serverId ? (appGetState()?.contacts?.servers || []).find(x => x.id === room.serverId) || null : null);

function within(folderId, allowed, all) {
  if (!Array.isArray(allowed)) return true;
  const ok = new Set(allowed);
  for (let f = folderId, n = 0; f && n < 30; n++) {
    if (ok.has(f)) return true;
    f = all.find(x => x.id === f)?.parentId || null;
  }
  return false;
}

const pathOf = (f, all) => {
  const names = [];
  for (let x = f, n = 0; x && n < 10; n++) { names.unshift(x.name); x = all.find(y => y.id === x.parentId); }
  return names.join(' / ');
};

export function foldersFor(ctx) {
  const room = roomOf(ctx);
  const server = serverOfRoom(room);
  const all = appGetState()?.notebook?.folders || [];
  if (server) {
    const sa = (server.assistants || []).find(a => a.id === ctx?.assistant?.id);
    const mine = all.filter(f => f.serverId === server.id);
    return mine.filter(f => within(f.id, sa?.folders, mine)).map(f => ({ id: f.id, name: f.name, path: pathOf(f, mine) }));
  }
  const own = all.filter(f => !f.serverId);
  return own.map(f => ({ id: f.id, name: f.name, path: pathOf(f, own) }));
}

export function placeFor(ctx, folder = null) {
  const room = roomOf(ctx);
  const server = serverOfRoom(room);
  const out = {};
  if (server && can(server, 'EDIT_NOTEBOOK')) out.serverId = server.id;
  if (folder) {
    const want = String(folder).trim().toLowerCase();
    const list = server && !out.serverId ? [] : foldersFor(ctx);
    const hit = list.find(f => f.id === folder) || list.find(f => f.path.toLowerCase() === want) || list.find(f => f.name.toLowerCase() === want);
    if (hit) out.folderId = hit.id;
    else out.note = `No folder "${folder}" it may use here — saved at the top of the Library. list_folders shows the folders.`;
  }
  return out;
}
