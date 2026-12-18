/**
 * "@Name …" at the start of a message: which assistant it is addressed to.
 * Longest name wins (so "@Vexy Pro" beats "@Vexy"); case-insensitive.
 * → { assistant, text }  text without the mention, or null.
 */
import { assistantHandle } from '../../features/people/handles';

/** Also its @handle — the name as one word (round 41 S6): "@part-part2 hi". */
export function resolveMention(text, assistants = []) {
  const t = String(text || '').trim();
  if (!t.startsWith('@')) return null;
  const lower = t.slice(1).toLowerCase();
  // Every way to name each one (its name, its handle); the LONGEST match wins
  // ("@Vexy Pro" is Vexy Pro, not Vexy; "@vexy-pro" too).
  const forms = [];
  for (const a of assistants) {
    if (!a?.name) continue;
    forms.push({ a, f: a.name.toLowerCase() });
    const h = assistantHandle(a).toLowerCase();
    if (h && h !== a.name.toLowerCase()) forms.push({ a, f: h });
  }
  const hit = forms.sort((x, y) => y.f.length - x.f.length)
    .find(x => lower.startsWith(x.f) && (lower.length === x.f.length || /[\s,:;.!?]/.test(lower[x.f.length])));
  if (!hit) return null;
  return { assistant: hit.a, text: t.slice(1 + hit.f.length).replace(/^[\s,:;]+/, '').trim() };
}
