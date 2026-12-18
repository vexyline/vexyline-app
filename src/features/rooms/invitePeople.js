/**
 * Whom you may invite into one of your rooms (round 45 M3): people you share
 * a server with on the room's host — the host refuses anyone else. Pure — tested.
 *
 *   lists   [[serverName, members]]   members: { id, handle, displayName, avatarUri, color }
 *   meId    your account on that host
 *   guests  ids already in the room
 * → [{ id, name, handle, avatarUri, color, via, inRoom }] sorted by name
 */
export function invitablePeople(lists, meId, guests = [], query = '') {
  const byId = new Map();
  for (const [serverName, members] of lists || []) {
    for (const m of members || []) {
      if (!m?.id || m.id === meId) continue;
      const had = byId.get(m.id);
      if (had) { if (serverName && !had.via.includes(serverName)) had.via.push(serverName); continue; }
      byId.set(m.id, {
        id: m.id, name: m.displayName || (m.handle ? `@${m.handle}` : '…'), handle: m.handle || null,
        avatarUri: m.avatarUri || null, color: m.color || null, via: serverName ? [serverName] : [],
        inRoom: (guests || []).includes(m.id),
      });
    }
  }
  const q = String(query || '').trim().toLowerCase();
  return [...byId.values()]
    .filter(p => !q || p.name.toLowerCase().includes(q) || (p.handle || '').toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
}
