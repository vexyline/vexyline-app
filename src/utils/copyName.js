/**
 * The name of a copy: "Tutor (copy)", then "Tutor (copy 2)", "Tutor (copy 3)"…
 * — never two copies with the same name. Copying a copy counts from the
 * original's name ("Tutor (copy 2)" → "Tutor (copy 3)").
 */
export function copyName(name, taken = [], word = 'copy', max = 40) {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tail = new RegExp(`\\s*\\(${esc}(?:\\s+\\d+)?\\)$`, 'i');
  const base = String(name || '').replace(tail, '').trim();
  const names = new Set(taken.map(n => String(n || '').trim().toLowerCase()));
  const fit = (suffix) => `${base.slice(0, Math.max(1, max - suffix.length - 1))} ${suffix}`;
  let candidate = fit(`(${word})`);
  for (let n = 2; names.has(candidate.toLowerCase()) && n < 1000; n++) candidate = fit(`(${word} ${n})`);
  return candidate;
}
