/**
 * ASSISTANTS FROM A CONVERSATION (round 156 — "it could be cool if assistant could change settings of
 * assistant? So assistant actually has all the tools to create any assistant from connection or by
 * assistant inside vexyline by itself"). Over a connection (MCP) agents have assistant_create /
 * assistant_update / assistant_settings on the host; here, in the app, an assistant makes and changes the
 * person's OWN assistants on this device — they travel to their other devices like any made by hand.
 *
 * Only in the person's own rooms (no server, no guests): in a shared room someone else could ask an
 * assistant answering from this phone to change its owner's assistants. Never a provider or a key — what an
 * assistant answers with stays the person's choice (its settings → Answers with).
 */
import { appDispatchAction, appGetState } from '../../appState';
import { addContact, updateContact } from '../../../store/slices/contactsSlice';
import { normalizeBlueprint, blueprintOf } from '../../../features/assistants/blueprint';
import { toContactRecord } from '../../../features/assistants/record';
import { canEditAssistant } from '../../../features/assistants/permissions';
import { t as tx } from '../../../i18n';

const roomOf = (ctx) => (appGetState().rooms?.rooms || []).find(r => r.id === ctx.roomId) || null;
/** The person's own room: not a server's, nobody else in it. Pure — tested. */
export function personalRoom(room) {
  if (!room) return true;   // a conversation outside any room (the app's own panel)
  return !room.serverId && !room.sync?.serverId && !(Array.isArray(room.guests) && room.guests.length) && !room.e2e;
}
const userId = () => appGetState().auth?.user?.id || null;
/** The person's own assistants: made by them, not a server's, not the built-in one. */
const mine = () => (appGetState().contacts?.contacts || []).filter(c => c.type === 'assistant' && !c.serverRef && !c.serverId && !c.instanceId && !c.isBuiltIn && c.source !== 'installed' && canEditAssistant(c, userId()));
const findMine = (ref) => {
  const want = String(ref || '').trim().toLowerCase();
  return mine().find(c => c.id === ref || (c.name || '').toLowerCase() === want) || null;
};

/** What the tool arguments change in a blueprint. Pure — tested. */
export function blueprintChanges(a = {}) {
  const out = {};
  const str = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined);
  if (str(a.name, 60)) out.name = str(a.name, 60);
  if (str(a.description, 300)) out.description = str(a.description, 300);
  if (str(a.instructions, 20000)) out.persona = str(a.instructions, 20000);
  if (str(a.greeting, 300)) out.greeting = str(a.greeting, 300);
  if (str(a.icon, 32)) out.avatarIcon = str(a.icon, 32);
  if (/^#[0-9a-fA-F]{6}$/.test(String(a.color || ''))) out.avatarColor = a.color;
  if (Array.isArray(a.goals)) out.goals = a.goals.filter(g => typeof g === 'string' && g.trim()).slice(0, 12);
  if (Array.isArray(a.boundaries)) out.boundaries = a.boundaries.filter(g => typeof g === 'string' && g.trim()).slice(0, 12);
  return out;
}

const FIELDS = {
  name: { type: 'string' },
  description: { type: 'string', description: 'One line people see' },
  instructions: { type: 'string', description: 'Who it is and how it works (its persona)' },
  goals: { type: 'array', items: { type: 'string' }, description: 'What it works towards' },
  boundaries: { type: 'array', items: { type: 'string' }, description: 'What it must never do' },
  greeting: { type: 'string' },
  icon: { type: 'string', description: 'A Feather icon name (zap, book, search, shopping-bag…)' },
  color: { type: 'string', description: '#rrggbb' },
};

export default {
  id: 'assistants',
  applies: (ctx) => !!ctx.assistant?.id && personalRoom(roomOf(ctx)),
  system: (ctx) => (ctx.toolsOffered
    ? 'Assistants: you can make the person a NEW assistant (create_assistant) or change one of THEIR assistants (update_assistant: name, description, instructions, goals, boundaries, greeting, icon, colour) — only when they ask. list_assistants shows theirs. What an assistant answers with (provider, model, on the host or this phone) is the person\'s choice in its settings: say where (its settings → Answers with), never a key.'
    : null),
  tools: () => [
    {
      name: 'list_assistants',
      brief: "The person's own assistants",
      description: "The person's own assistants on this device: id, name, description.",
      parameters: { type: 'object', properties: {} },
      async run() {
        const list = mine();
        return list.length ? list.map(c => `${c.name} (id ${c.id})${c.description ? ` — ${c.description}` : ''}`).join('\n') : 'No assistants of their own yet.';
      },
    },
    {
      name: 'create_assistant',
      brief: 'Make the person a new assistant',
      description: 'Make the person a new assistant of their own (on all their devices). Only when they asked for one.',
      parameters: { type: 'object', properties: FIELDS, required: ['name', 'instructions'] },
      activity: () => tx('steps.makingAssistant', 'Making an assistant'),
      async run(args) {
        const ch = blueprintChanges(args);
        if (!ch.name || !ch.persona) return 'Not made: give it a name and instructions.';
        if (findMine(ch.name)) return `Not made: they already have an assistant named ${ch.name} — update_assistant changes it.`;
        const rec = toContactRecord(normalizeBlueprint({ kind: 'assistant', ...ch }), { ownerId: userId() });
        appDispatchAction(addContact(rec));
        return `Made ${rec.name} (id ${rec.id}). It is in their row of assistants on all their devices; what it answers with is chosen in its settings (Answers with) — tell them.`;
      },
    },
    {
      name: 'update_assistant',
      brief: "Change one of the person's assistants",
      description: "Change one of the person's own assistants: its name, description, instructions, goals, boundaries, greeting, icon or colour. Only when they asked.",
      parameters: { type: 'object', properties: { assistant: { type: 'string', description: 'Its id or name' }, ...FIELDS }, required: ['assistant'] },
      activity: () => tx('steps.changingAssistant', 'Changing an assistant'),
      async run(args) {
        const c = findMine(args.assistant);
        if (!c) return `Not changed: "${args.assistant}" is not one of their own assistants (list_assistants).`;
        const ch = blueprintChanges(args);
        if (!Object.keys(ch).length) return 'Nothing to change: say what to change.';
        if (ch.name && ch.name.toLowerCase() !== (c.name || '').toLowerCase() && findMine(ch.name)) return `Not changed: another assistant is named ${ch.name}.`;
        const bp = normalizeBlueprint({ ...blueprintOf(c), ...ch, avatarUri: c.avatarUri || null, bannerUri: c.bannerUri || null });
        const rec = toContactRecord(bp, { existing: c });
        // What the editor keeps beside the blueprint (its provider, picture, settings) stays as it was.
        appDispatchAction(updateContact({ ...c, ...rec, connectionId: c.connectionId ?? null, model: c.model ?? null, avatarUri: c.avatarUri || null }));
        return `Changed ${bp.name}: ${Object.keys(ch).map(k => (k === 'persona' ? 'instructions' : k === 'avatarIcon' ? 'icon' : k === 'avatarColor' ? 'colour' : k)).join(', ')}.`;
      },
    },
  ],
};
