/**
 * PUBLIC ASSISTANTS (round 39 S7) — a server's assistant anyone on its host may
 * find and talk to, outside the server. Added here it is an assistant in your
 * list and the Rooms bar like your own: `pub:<server>:<id>`, answered on the
 * host with the server's providers in a room synced to that host — or, when it
 * allows your own provider and you choose it, here with your model and its
 * instructions. Pure (tested).
 */
export const publicId = (serverId, id) => `pub:${serverId}:${id}`;
export const isPublicId = (id) => /^pub:[^:]+:.+/.test(String(id || ''));

export function contactFromPublic(instanceId, p, { useOwn = false, now = new Date() } = {}) {
  const own = !!(useOwn && p.ownProvider);
  return {
    id: publicId(p.server, p.id), type: 'assistant', name: p.name,
    description: p.description || '', avatarColor: p.color || '#7C6CF2', avatarIcon: p.icon || 'zap',
    remote: { instanceId, serverId: p.server, id: p.id, serverName: p.serverName || null, ownProvider: !!p.ownProvider },
    // Answered on the host (the server pays), unless you ask it with your own provider.
    answersOn: own ? 'device' : 'host', hostInstance: instanceId,
    useOwnProvider: own,
    ...(own ? { systemPrompt: String(p.instructions || '') } : {}),
    createdAt: now.toISOString(),
  };
}

/**
 * A SERVER'S ASSISTANT IN YOUR CONTACTS (round 41 E2): added from its profile
 * ("person +"), it shows in your Rooms bar like your own. It still answers
 * only in its server — a new room with it is a room THERE. `serverRef` marks
 * it (never edited or duplicated here; removing it removes only the contact).
 * Its id is the assistant's own, so its rooms are found by it. Pure (tested).
 */
export function contactFromServerAssistant(server, a, { now = new Date() } = {}) {
  return {
    id: a.id, type: 'assistant', name: a.name, description: a.description || '',
    avatarColor: a.color || '#7C6CF2', avatarIcon: a.icon || 'zap',
    serverRef: { serverId: server.id, instanceId: server.instanceId, id: a.id, serverName: server.name || null },
    ...(a.profile?.goals?.length ? { goals: a.profile.goals } : {}),
    answersOn: 'host', hostInstance: server.instanceId,
    createdAt: now.toISOString(),
  };
}
