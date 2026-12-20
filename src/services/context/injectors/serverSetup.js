/**
 * ARMING A SERVER FROM ITS OWN ROOMS (round 157 — "automatic arming of server organizations"). Agents over
 * MCP could already shape a server (server_structure, space_create, room_create, role_create…); an assistant
 * in the app could not. Here, in a server's room, an assistant sets the server up for the person: reads its
 * shape, makes spaces, rooms and roles, adds the person's own assistants and puts assistants in rooms —
 * through the person's own session, so the host checks their permissions (MANAGE_ROOMS, MANAGE_ROLES,
 * ADD_ASSISTANTS) exactly as when they tap.
 *
 * Only for the person's OWN messages: in a server room an assistant answering from this phone may be
 * answering someone else, and nobody else shapes the person's server through it. Roles never grant
 * ADMINISTRATOR, MANAGE_SERVER or MANAGE_ROLES — those a person gives by hand.
 */
import { appDispatchAction, appGetState } from '../../appState';
import { updateRoomMeta } from '../../../store/slices/roomsSlice';
import { can, createSpace, createServerRoom, createRole, addServerAssistant, rolesOf } from '../../server/serverSync';
import { LIVE_PERMS } from '../../../constants/serverPermissions';
import { serverText } from '../../server/protocol';
import { t as tx } from '../../../i18n';

const NEVER = new Set(['ADMINISTRATOR', 'MANAGE_SERVER', 'MANAGE_ROLES']);
const roomOf = (ctx) => (appGetState().rooms?.rooms || []).find(r => r.id === ctx.roomId) || null;
const serverOf = (room) => {
  const sid = room?.serverId || room?.sync?.serverId;
  return sid ? (appGetState().contacts?.servers || []).find(s => s.id === sid) || null : null;
};
/** The message being answered is the person's own (not another member's). Pure — tested. */
export function askedByMe(turnMessages = []) {
  const last = [...(turnMessages || [])].reverse().find(m => m && m.role !== 'assistant');
  return !last || last.isOwn !== false;
}
/** What a role may grant: live permissions, never the three a person gives by hand. Pure — tested. */
export function rolePerms(list = []) {
  const want = (Array.isArray(list) ? list : []).map(p => String(p || '').trim().toUpperCase().replace(/\s+/g, '_'));
  return { ok: [...new Set(want.filter(p => LIVE_PERMS.has(p) && !NEVER.has(p)))], dropped: want.filter(p => !LIVE_PERMS.has(p) || NEVER.has(p)) };
}
const roomsOf = (server) => (appGetState().rooms?.rooms || []).filter(r => (r.sync?.serverId || r.serverId) === server.id);
const byName = (list, ref, key = 'name') => {
  const w = String(ref || '').trim().replace(/^#/, '').toLowerCase();
  return list.find(x => x.id === ref) || list.find(x => String(x[key] || '').toLowerCase() === w) || null;
};
const mine = () => (appGetState().contacts?.contacts || []).filter(c => c.type === 'assistant' && !c.serverRef && !c.serverId && !c.isBuiltIn);
const fail = (e) => serverText(e) || e?.message || String(e);

export default {
  id: 'serverSetup',
  applies: (ctx) => !!ctx.assistant?.id && !!serverOf(roomOf(ctx)) && askedByMe(ctx.turnMessages),
  system: (ctx) => (ctx.toolsOffered
    ? 'Setting up this server: when the person asks to organise or arm it ("set up my shop\'s server", "make a support space"), read server_structure first, propose the shape in one short list (spaces, rooms, roles, which assistants where), then make it — create_space, create_room, create_role, add_assistant_to_server, set_room_assistants. Change what exists; never duplicate a space or room that is already there. Say what you made at the end, in one list.'
    : null),
  tools: (ctx) => {
    const room = roomOf(ctx);
    const server = serverOf(room);
    const sv = () => (appGetState().contacts?.servers || []).find(s => s.id === server?.id) || server;
    return [
      {
        name: 'server_structure', brief: "This server's spaces, rooms, roles and assistants",
        description: "This server's shape: its spaces, the rooms in each (with their assistants), its roles and their permissions, its assistants, and what the person may change here.",
        parameters: { type: 'object', properties: {} },
        activity: () => tx('steps.readingServer', 'Reading the server'),
        async run() {
          const s = sv();
          const rooms = roomsOf(s);
          const spaces = s.spaces || [];
          const assistantName = (id) => (s.assistants || []).find(a => a.id === id)?.name || mine().find(a => a.id === id)?.name || id;
          const roomLine = (r) => `  - #${r.title} (id ${r.id})${(r.assistantIds || []).length ? ` · assistants: ${r.assistantIds.map(assistantName).join(', ')}` : ''}`;
          const out = [`Server "${s.name}" (id ${s.id}).`];
          for (const sp of spaces) { out.push(`- Space ${sp.name} (id ${sp.id})`); rooms.filter(r => r.spaceId === sp.id).forEach(r => out.push(roomLine(r))); }
          const loose = rooms.filter(r => !r.spaceId || !spaces.some(sp => sp.id === r.spaceId));
          if (loose.length) { out.push('- Outside any space'); loose.forEach(r => out.push(roomLine(r))); }
          const roles = rolesOf(s.id);
          out.push(roles.length ? `Roles: ${roles.map(r => `${r.name} (${(r.perms || []).join(', ') || 'no permissions'})`).join('; ')}` : 'Roles: none yet.');
          out.push(`Assistants here: ${(s.assistants || []).map(a => a.name).join(', ') || 'none'}. The person's own, not here yet: ${mine().filter(a => !(s.assistants || []).some(x => x.id === a.id)).map(a => a.name).join(', ') || 'none'}.`);
          out.push(`The person may: ${['MANAGE_ROOMS', 'MANAGE_ROLES', 'ADD_ASSISTANTS', 'MANAGE_ASSISTANTS'].filter(p => can(s, p)).join(', ') || 'change nothing here'}.`);
          return out.join('\n');
        },
      },
      {
        name: 'create_space', brief: 'A space (a group of rooms) in this server',
        description: 'Make a space in this server (MANAGE_ROOMS). An existing one with that name is the answer.',
        parameters: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
        activity: (a) => tx('steps.makingSpace', 'Making the space {{p1}}', { p1: a?.name || '' }),
        async run(args) {
          const s = sv(); const name = String(args.name || '').trim().slice(0, 60);
          if (!name) return 'Give the space a name.';
          const have = byName(s.spaces || [], name);
          if (have) return `The space ${have.name} is already there (id ${have.id}) — use it.`;
          try { const sp = await createSpace(s, name); return `Space ${sp?.name || name} made (id ${sp?.id}).`; } catch (e) { return `Not made: ${fail(e)}`; }
        },
      },
      {
        name: 'create_room', brief: 'A room in this server (in a space)',
        description: 'Make a room in this server, in a space when you name one (MANAGE_ROOMS). An existing room with that title in that space is the answer.',
        parameters: { type: 'object', properties: { title: { type: 'string' }, space: { type: 'string', description: 'A space name or id (optional)' } }, required: ['title'] },
        activity: (a) => tx('steps.makingRoom', 'Making the room {{p1}}', { p1: a?.title || '' }),
        async run(args) {
          const s = sv(); const title = String(args.title || '').trim().replace(/^#/, '').slice(0, 80);
          if (!title) return 'Give the room a title.';
          let spaceId = null;
          if (args.space) { const sp = byName(s.spaces || [], args.space); if (!sp) return `No space "${args.space}" here — create_space first.`; spaceId = sp.id; }
          const have = roomsOf(s).find(r => r.title.toLowerCase() === title.toLowerCase() && (r.spaceId || null) === spaceId);
          if (have) return `#${have.title} is already there (id ${have.id}) — use it.`;
          try { const r = await createServerRoom(s, title, { spaceId }); return `Room #${r?.title || title} made${spaceId ? ' in its space' : ''} (id ${r?.id || '?'}).`; } catch (e) { return `Not made: ${fail(e)}`; }
        },
      },
      {
        name: 'create_role', brief: 'A role with permissions',
        description: `Make a role (MANAGE_ROLES) with permissions from: ${[...LIVE_PERMS].filter(p => !NEVER.has(p)).join(', ')}. Never ADMINISTRATOR, MANAGE_SERVER or MANAGE_ROLES (a person gives those). People get it from their profile in the app.`,
        parameters: { type: 'object', properties: { name: { type: 'string' }, permissions: { type: 'array', items: { type: 'string' } }, color: { type: 'string', description: '#rrggbb' } }, required: ['name', 'permissions'] },
        activity: (a) => tx('steps.makingRole', 'Making the role {{p1}}', { p1: a?.name || '' }),
        async run(args) {
          const s = sv(); const name = String(args.name || '').trim().slice(0, 40);
          if (!name) return 'Give the role a name.';
          if (byName(rolesOf(s.id), name)) return `The role ${name} is already there — change it in the app.`;
          const p = rolePerms(args.permissions);
          if (!p.ok.length) return `Not made: none of those permissions can be given here (${p.dropped.join(', ') || 'none given'}).`;
          const color = /^#[0-9a-fA-F]{6}$/.test(String(args.color || '')) ? args.color : null;
          try { await createRole(s, { name, perms: p.ok, color }); return `Role ${name} made with ${p.ok.join(', ')}${p.dropped.length ? ` (left out: ${p.dropped.join(', ')})` : ''}. People get it from their profile in the server.`; } catch (e) { return `Not made: ${fail(e)}`; }
        },
      },
      {
        name: 'add_assistant_to_server', brief: "Add one of the person's assistants to this server",
        description: "Add one of the person's OWN assistants to this server (ADD_ASSISTANTS), so members can ask it and rooms can have it.",
        parameters: { type: 'object', properties: { assistant: { type: 'string', description: 'Its name or id' } }, required: ['assistant'] },
        activity: (a) => tx('steps.addingAssistant', 'Adding {{p1}} to the server', { p1: a?.assistant || '' }),
        async run(args) {
          const s = sv(); const a = byName(mine(), args.assistant);
          if (!a) return `"${args.assistant}" is not one of the person's own assistants.`;
          if ((s.assistants || []).some(x => x.id === a.id)) return `${a.name} is already in this server.`;
          try { const r = await addServerAssistant(s, a); return `${a.name} is in the server now${r?.onHost ? ' (it answers on the host)' : ' (it answers from the person\'s device while the app is open)'}.`; } catch (e) { return `Not added: ${fail(e)}`; }
        },
      },
      {
        name: 'set_room_assistants', brief: "Which assistants a room has",
        description: "Set the assistants of a room of this server (the server's assistants, by name). An assistant alone in a room answers there without being named.",
        parameters: { type: 'object', properties: { room: { type: 'string', description: 'Room title or id' }, assistants: { type: 'array', items: { type: 'string' } } }, required: ['room', 'assistants'] },
        activity: (a) => tx('steps.roomAssistants', 'Choosing the assistants of {{p1}}', { p1: a?.room || '' }),
        async run(args) {
          const s = sv(); const r = byName(roomsOf(s), args.room, 'title');
          if (!r) return `No room "${args.room}" in this server.`;
          if (!can(s, 'MANAGE_ROOMS')) return 'Not changed: the person may not manage rooms here (MANAGE_ROOMS).';
          const ids = []; const missing = [];
          for (const w of (args.assistants || []).slice(0, 8)) { const a = byName(s.assistants || [], w); if (a) ids.push(a.id); else missing.push(w); }
          appDispatchAction(updateRoomMeta({ roomId: r.id, changes: { assistantIds: [...new Set(ids)] } }));
          return `#${r.title}: ${ids.length ? (s.assistants || []).filter(a => ids.includes(a.id)).map(a => a.name).join(', ') : 'no assistants'}.${missing.length ? ` Not in this server: ${missing.join(', ')} (add_assistant_to_server first).` : ''}`;
        },
      },
    ];
  },
};
