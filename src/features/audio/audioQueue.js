/**
 * Previous / next track for the player (round 33 M4), from where the track
 * was started: a ROOM (every audio file and audio entry of the conversation,
 * oldest first) or the NOTEBOOK (its audio entries, in the list's order).
 * Read when asked — nothing subscribes while you listen.
 */
import { messageStore } from '../../db/store';
import { cmp } from '../../utils/compare';

/** A room's audio, oldest first: [{ id, uri, title, artifactId }]. */
export function roomAudioItems(roomId, artifacts = []) {
  const byId = new Map(artifacts.map(a => [a.id, a]));
  const msgs = (messageStore.snapshot(roomId)?.data || []).slice().reverse();
  const out = []; const seen = new Set();
  const push = (it) => { if (!it.uri || seen.has(it.id)) return; seen.add(it.id); out.push(it); };
  for (const m of msgs) {
    for (const a of m.attachments || []) {
      if (a?.type !== 'audio' || !a.uri) continue;
      push({ id: a.artifactId || a.uri, uri: a.uri, title: a.title || null, artifactId: a.artifactId || null });
    }
    const ids = m.artifactIds?.length ? m.artifactIds : (m.artifactId ? [m.artifactId] : []);
    for (const id of ids) {
      const art = byId.get(id);
      if (art?.type === 'audio' && art.uri) push({ id: art.id, uri: art.uri, title: art.title || null, artifactId: art.id });
    }
  }
  return out;
}

/** The Notebook's audio entries, newest first (as the list shows them). */
export function notebookAudioItems(artifacts = []) {
  return artifacts.filter(a => a.type === 'audio' && a.uri)
    .slice().sort((x, y) => cmp(y.createdAt, x.createdAt))
    .map(a => ({ id: a.id, uri: a.uri, title: a.title || null, artifactId: a.id }));
}

/** The list a track belongs to (its room's audio, or the Library's). */
export function listOf(track, artifacts = []) {
  const ctx = track?.context || (track?.artifactId ? { kind: 'notebook' } : null);
  if (!ctx) return [];
  return ctx.kind === 'room' && ctx.roomId ? roomAudioItems(ctx.roomId, artifacts) : notebookAudioItems(artifacts);
}

/**
 * The track to play when one ENDS (round 36 A1), by the player's order mode:
 * once → null · one → the same · order → the next (null after the last) ·
 * all → the next, the first after the last · shuffle → a random other one.
 * Pure (the list and the random source come in) — tested.
 */
export function afterEnd(track, list, order, random = Math.random) {
  if (!track || order === 'once') return null;
  if (order === 'one') return { id: track.id, uri: track.uri, title: track.title, artifactId: track.artifactId || null, same: true };
  const i = list.findIndex(x => x.id === track.id);
  if (order === 'shuffle') {
    const others = list.filter((_, j) => j !== i);
    return others.length ? others[Math.floor(random() * others.length)] : null;
  }
  if (i < 0) return null;
  if (i + 1 < list.length) return list[i + 1];
  return order === 'all' && list.length ? list[0] : null;
}

/** → { prev, next } (items or null) around the current track. */
export function neighboursOf(track, artifacts = []) {
  if (!track?.id) return { prev: null, next: null };
  const ctx = track.context || (track.artifactId ? { kind: 'notebook' } : null);
  if (!ctx) return { prev: null, next: null };
  const list = ctx.kind === 'room' && ctx.roomId ? roomAudioItems(ctx.roomId, artifacts) : notebookAudioItems(artifacts);
  const i = list.findIndex(x => x.id === track.id);
  if (i < 0) return { prev: null, next: null };
  return { prev: list[i - 1] || null, next: list[i + 1] || null };
}

/** The track to load for an item, keeping the same context (so prev / next keep working). */
export const trackFor = (item, context) => ({ id: item.id, uri: item.uri, title: item.title || 'Audio', artifactId: item.artifactId || null, context: context || null });
