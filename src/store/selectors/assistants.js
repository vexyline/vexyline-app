import { createSelector } from '@reduxjs/toolkit';

// Assistants live in contacts (type 'assistant'). This read an old location
// (contextProfile.assistants) — every lookup failed, so the Notebook's
// "Made by" filter showed every assistant as "Removed assistant".
const raw = (st) => st.contacts?.contacts;

export const selectAssistantsById = createSelector([raw], (list) => {
  if (!list) return {};
  if (!Array.isArray(list)) return list;          // already a map
  return Object.fromEntries(list.filter(a => a.type === 'assistant').map(a => [a.id, { ...a, color: a.avatarColor }]));
});

const rawServers = (st) => st.contacts?.servers;

/**
 * id → avatar colour, for the room's bubbles (one per assistant author):
 * mine, and every server's assistants (round 41 S3 — one made on another
 * phone is not in my contacts; its replies fell back to a colour from its id).
 * Mine win: the same assistant in a server I own keeps my colour.
 */
export const selectAssistantColors = createSelector([selectAssistantsById, rawServers], (byId, servers) => {
  const out = {};
  for (const sv of servers || []) for (const a of sv.assistants || []) if (a?.id && a.color) out[a.id] = a.color;
  for (const [id, a] of Object.entries(byId)) if (a?.avatarColor) out[id] = a.avatarColor;
  return out;
});

/** A server assistant's profile by id (any server I am in) — for phones that do not have it as a contact. */
export const selectServerAssistantsById = createSelector([rawServers], (servers) => {
  const out = {};
  for (const sv of servers || []) for (const a of sv.assistants || []) if (a?.id && !out[a.id]) out[a.id] = { ...a, serverId: sv.id, instanceId: sv.instanceId };
  return out;
});
