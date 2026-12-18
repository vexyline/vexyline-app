/**
 * What the workspace tools SAY — one place, so every read and write names
 * the same things: the workspace (name and id), the file's revision before
 * and after, the change set, and how much changed.
 */

/** "3d ago", "5 min ago" — from an ISO date. */
export function ageOf(iso, now = Date.now()) {
  const t = Date.parse(iso || '');
  if (Number.isNaN(t)) return 'at an unknown time';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400 * 2) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

/** A writeTracked result for the model. ws = { id, name } */
export function writeResult(ws, path, r) {
  const where = `${ws.name} (workspace_id=${ws.id})`;
  if (r.conflict) {
    return `NOT written: ${path} in ${where} changed since revision you based this on — it is now ${r.revision}. Nothing was changed. read_file it again (or write with base_revision=${r.revision} if replacing it is still right).`;
  }
  if (r.replayed) return `Already done (same request_id): ${path} in ${where} · change set ${r.changeSet} · now ${r.revision} (+${r.added} −${r.removed}). Nothing was written again.`;
  if (!r.changed) return `${path} in ${where} already had exactly that content (revision ${r.revision}).`;
  return `Wrote ${path} in ${where} · revision ${r.previous} → ${r.revision} · change set ${r.changeSet} · +${r.added} −${r.removed} lines.`;
}

/** run_script timing: start-up (the page / Python loading) and the run itself. */
export function sandboxTiming(r) {
  if (r.startupMs == null) return `${r.ms} ms (sandbox)`;
  const wait = Math.max(0, r.ms - r.startupMs - (r.execMs || 0));
  const parts = [`run ${r.execMs} ms`];
  if (r.startupMs > 20) parts.unshift(`start-up ${r.startupMs} ms${r.startupMs > 1500 ? ' (Python loading — once per app session)' : ''}`);
  if (wait > 150) parts.unshift(`waiting for the sandbox ${wait} ms`);
  return `${r.ms} ms in all (sandbox: ${parts.join(', ')})`;
}
