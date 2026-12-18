/**
 * @people and #servers / #spaces (round 36 S13).
 *
 *   tagOf(name)                 a space's #tag from its name ("Design team" → design-team)
 *   useMentionPools(room)       { people, tags } for the composer's suggestions —
 *                               from the room's HOST (a server room: its members,
 *                               assistants, spaces; otherwise contacts and servers there)
 *   linkMentions(text)          @x / #x in a message → [@x](vx:@x) links (code untouched)
 *   setMentionHandler(fn)       the screen showing messages handles taps (vx: links)
 *   openMention(token)
 */
import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useServerMembers } from '../../services/server/serverSync';

// Pure helpers live in ./handles (no store imports — services use them too).
import { tagOf, assistantHandle, dedupeMentions } from './handles';

export { tagOf, assistantHandle, dedupeMentions };

const EMPTY = [];

export function useMentionPools(room, { exclude = [] } = {}) {
  const servers = useSelector(st => st.contacts?.servers) || EMPTY;
  const contacts = useSelector(st => st.contacts?.contacts) || EMPTY;
  const instances = useSelector(st => st.instances?.list) || EMPTY;
  const server = room?.serverId ? servers.find(x => x.id === room.serverId) || null : null;
  const hostId = server?.instanceId || room?.sync?.instanceId || null;
  const members = useServerMembers(server?.id || null);
  return useMemo(() => {
    const me = new Set([...exclude, ...instances.map(i => i.accountId).filter(Boolean)]);
    const seen = new Set();
    const people = [];
    const add = (p) => { if (!p.id || seen.has(p.id) || me.has(p.id)) return; seen.add(p.id); people.push(p); };
    for (const m of members) add({ id: m.id, name: m.displayName || `@${m.handle}`, handle: m.handle });
    for (const a of server?.assistants || []) add({ id: `sa:${a.id}`, name: a.name, handle: assistantHandle(a), isAssistant: true, color: a.color, icon: a.icon });
    // A server's room: its people only (round 85 — contacts who are not on the server were offered).
    if (!server) for (const c of contacts) if (c.type === 'person' && c.handle && (!hostId || c.instanceId === hostId)) add({ id: c.accountId || c.id, name: c.name, handle: c.handle });
    const tags = [];
    if (server) for (const sp of server.spaces || []) tags.push({ id: `space:${sp.id}`, group: 'spaces', label: sp.name, token: `#${tagOf(sp.name)}`, icon: 'hash' });
    for (const sv of servers) {
      if (!sv.handle || (hostId && sv.instanceId !== hostId)) continue;
      tags.push({ id: `server:${sv.id}`, group: 'servers', label: sv.name, token: `#${sv.handle}`, icon: 'globe' });
    }
    return { people, tags, server, hostId };
  }, [members, server, contacts, servers, instances, hostId, exclude]);
}

/**
 * Who "@" offers in a room (round 85, asked for). Pure — tested.
 *   a server's room: its members and its assistants (from the host), plus those of the room's
 *     participants who are among them;
 *   any other room: everyone in it — its participants — and nobody else.
 */
export function mentionPool(participants, hostPeople, server) {
  if (!server) return dedupeMentions(participants || []);
  const sa = new Set((server.assistants || []).map(a => a.id));
  const members = new Set((hostPeople || []).filter(p => !p.isAssistant).map(p => p.id));
  return dedupeMentions([...(hostPeople || []), ...(participants || [])])
    .filter(p => (p.isAssistant ? sa.has(String(p.id).replace(/^sa:/, '')) : members.has(p.id)));
}

const MENTION = /(^|[\s(>])([@#])([A-Za-z0-9][\w.-]{1,39})(?=$|[\s),.!?;:])/g;
/** Mentions → markdown links, outside `code` (pure — tested). */
export function linkMentions(text) {
  const src = String(text || '');
  if (!/[@#]/.test(src)) return src;
  return src.split(/(`[^`]*`)/).map((part, i) => (i % 2 ? part
    : part.replace(MENTION, (m, pre, sig, name) => `${pre}[${sig}${name}](vx:${encodeURIComponent(sig + name)})`))).join('');
}

let handler = null;
export function setMentionHandler(fn) { handler = fn; return () => { if (handler === fn) handler = null; }; }
export function openMention(href) {
  const token = decodeURIComponent(String(href || '').replace(/^vx:/, ''));
  if (handler) handler(token);
}
