/**
 * The Library by id, built ONCE per artifacts array (round 54). Every card and reply in a room
 * looked its entry up with artifacts.find(...) on EVERY store change (5 a second while an
 * assistant works) — dozens of linear scans over a large Library per change.
 */
const cache = new WeakMap();   // artifacts array → Map(id → artifact)

export function artifactIndex(artifacts) {
  if (!artifacts) return new Map();
  let m = cache.get(artifacts);
  if (!m) { m = new Map(); for (const a of artifacts) m.set(a.id, a); cache.set(artifacts, m); }
  return m;
}

export const artifactById = (st, id) => artifactIndex(st.notebook?.artifacts).get(id) || null;
