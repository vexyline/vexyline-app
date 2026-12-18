/**
 * Who wrote here, from the messages this phone has (round 46 P1) — when the
 * host is not reachable, and to make sure YOU are listed. Pure — tested.
 */
import { cmp } from '../../utils/compare';
export function peopleFromMessages(messages, me) {
  const by = new Map();
  for (const m of messages || []) {
    if (m.role === 'assistant') continue;
    const id = m.isOwn ? me?.accountId : m.userId;
    if (!id) continue;
    const had = by.get(id) || { id, handle: m.isOwn ? me?.handle || null : null, displayName: m.isOwn ? (me?.displayName || null) : (m.displayName || null), messages: 0, last: m.createdAt };
    had.messages += 1;
    if (String(m.createdAt || '') > String(had.last || '')) had.last = m.createdAt;
    by.set(id, had);
  }
  return [...by.values()].sort((a, b) => cmp(b.last, a.last));
}
