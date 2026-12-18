/**
 * ASKING A SERVER'S ASSISTANT WITH YOUR OWN PROVIDER (round 39 S5/S7) — when
 * the assistant allows it and you chose it (its sheet → "Ask with my
 * provider"), an @mention of it is answered by THIS phone, with your model and
 * key and the assistant's instructions for the server; the message tells the
 * host (selfAnswer) so it does not answer too. Pure (tested).
 */
import { tagOf } from '../people/mentions';
import { namesHandle, assistantHandle } from '../people/handles';

export const ownKey = (serverId, assistantId) => `${serverId}:${assistantId}`;

/** The server assistants this message asks that this phone should answer with your provider. */
export function ownTargets(server, text, prefs = {}) {
  const low = String(text || '').toLowerCase();
  if (!server || !low.includes('@')) return [];
  return (server.assistants || []).filter(sa => sa.ownProvider && prefs[ownKey(server.id, sa.id)]
    && (namesHandle(low, sa.name) || namesHandle(low, tagOf(sa.name)) || namesHandle(low, assistantHandle(sa))));   // round 116: whole handles only
}

/** A server assistant as this phone runs it: its name and colour, the server's instructions for it. */
export function asLocalAssistant(sa, settings) {
  return {
    id: sa.id, type: 'assistant', name: sa.name, avatarColor: sa.color || null, avatarIcon: sa.icon || 'zap',
    description: sa.description || '', systemPrompt: String(settings?.instructions || '').trim(),
    serverAssistant: true,
  };
}
