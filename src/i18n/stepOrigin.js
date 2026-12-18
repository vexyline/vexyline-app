/**
 * WHAT A STEP'S WORDS WERE MADE FROM (round 122). The assistant's steps ("Searching: …") were kept as
 * text in the language of the moment: a reply written while the app was in Arabic kept Arabic steps
 * after switching to English. Each step's words now remember their key and values, and are worded
 * again in the language shown. Pure — tested.
 */
const ORIGINS = new Map();   // rendered step text → { k, f?, p? } (the latest 400)

export const isStepKey = (key) => typeof key === 'string' && (key.startsWith('steps.') || key.startsWith('room.hostStep.'));

export function rememberOrigin(text, k, f, params) {
  if (typeof text !== 'string' || !text) return;
  const p = {};
  for (const [name, v] of Object.entries(params || {})) {
    if (name === 'defaultValue') continue;
    // A step's words inside another's ("{{label}} · 4,000 characters so far"): kept as its origin too.
    p[name] = typeof v === 'string' && ORIGINS.has(v) ? { o: ORIGINS.get(v) } : v;
  }
  ORIGINS.delete(text);
  ORIGINS.set(text, { k, ...(f ? { f } : {}), ...(Object.keys(p).length ? { p } : {}) });
  if (ORIGINS.size > 400) ORIGINS.delete(ORIGINS.keys().next().value);
}

/** What these step words were made from — { k, f?, p? } — or null (words from elsewhere). */
export const originOf = (text) => ORIGINS.get(text) || null;

/** A step's words in the language shown now (`t` = the app's translate). */
export function wordAgain(step, t) {
  const o = step?.o;
  if (!o?.k) return step?.label ?? '';
  const params = {};
  for (const [name, v] of Object.entries(o.p || {})) params[name] = v && typeof v === 'object' && v.o ? wordAgain({ o: v.o, label: '' }, t) : v;
  const out = t(o.k, o.f || step.label || '', params);
  return typeof out === 'string' && out ? out : (step.label ?? '');
}
