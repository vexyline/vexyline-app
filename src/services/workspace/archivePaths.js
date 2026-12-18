/** Pure archive member normalization. No filesystem access belongs here. */
export function normalizeArchiveMember(raw) {
  const value = String(raw || '').replace(/\\/g, '/');
  if (value.startsWith('/') || /^[A-Za-z]:($|\/)/.test(value)) return { unsafe: true };
  const parts = value.split('/');
  if (parts.some(p => p === '..')) return { unsafe: true };
  return { path: parts.filter(p => p && p !== '.').join('/') };
}

export function selectWorkspace(list, name) {
  const n = String(name || '').toLowerCase();
  const matches = !name
    ? list
    : list.filter(w => w.id === name || w.artifactId === name || (w.name || '').toLowerCase() === n);
  return matches.length === 1 ? matches[0] : null;
}

export function matchingWorkspaces(list, name) {
  if (!name) return list.slice();
  const n = String(name).toLowerCase();
  return list.filter(w => w.id === name || w.artifactId === name || (w.name || '').toLowerCase() === n);
}
