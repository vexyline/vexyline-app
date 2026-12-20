/**
 * KEYBOARD SHORTCUTS (round 137 — "introduce some shortcuts … only on devices with keyboard … in
 * settings … we should be able to select our own combinations … mute the microphone for example").
 *
 *   ACTIONS     what can have a shortcut, its default, whether it works with the app in the background
 *               (desktop: "global" — in a game, the call keeps answering to it)
 *   combos      "Mod+Shift+M": Mod is Ctrl, or ⌘ on a Mac; written the same on every system, shown
 *               the system's way (⌘⇧M on a Mac)
 *   the listener one keydown handler for the whole app: the newest combo wins, typing in a field is
 *               left alone unless the combo has Ctrl / ⌘ / Alt
 *
 * Keyboards: always on the web and the desktop app; a phone or tablet shows the page once a
 * keyboard has been used in the app (a key pressed outside a text field).
 * Pure but the listener — tested.
 */

export const ACTIONS = [
  { id: 'toggleMic', group: 'call', def: 'Mod+Shift+M', global: true },
  { id: 'toggleCam', group: 'call', def: 'Mod+Shift+E', global: false },
  { id: 'toggleScreen', group: 'call', def: 'Mod+Shift+S', global: false },
  { id: 'toggleOverlay', group: 'call', def: 'Mod+Shift+O', global: true, desktopOnly: true },
  { id: 'cycleLayout', group: 'call', def: 'Mod+Shift+G', global: false },
  { id: 'leaveCall', group: 'call', def: 'Mod+Shift+H', global: false },
  // Round 139: held, not pressed — the microphone is on only while the key is down. No default: you pick it.
  { id: 'pushToTalk', group: 'call', def: null, global: true, hold: true },
  { id: 'search', group: 'app', def: 'Mod+K', global: false },
  { id: 'settings', group: 'app', def: 'Mod+Comma', global: false },
  { id: 'shortcuts', group: 'app', def: 'Mod+Slash', global: false },
];
export const actionOf = (id) => ACTIONS.find(a => a.id === id) || null;

const MODS = ['Mod', 'Ctrl', 'Alt', 'Shift', 'Meta'];
const NAMED = { ',': 'Comma', '.': 'Period', '/': 'Slash', ';': 'Semicolon', "'": 'Quote', '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', '-': 'Minus', '=': 'Equal', '`': 'Backquote', ' ': 'Space' };
const SHOW = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc' };

/** The key of a keyboard event, layout-proof for letters and digits (e.code), else e.key. */
export function keyOf(e) {
  const code = String(e?.code || '');
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
  if (Object.values(NAMED).includes(code)) return code;
  if (/^Arrow(Up|Down|Left|Right)$/.test(code) || ['Escape', 'Enter', 'Tab', 'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown', 'Insert'].includes(code)) return code;
  const k = String(e?.key || '');
  if (NAMED[k]) return NAMED[k];
  if (/^[a-z0-9]$/i.test(k)) return k.toUpperCase();
  if (['Control', 'Shift', 'Alt', 'Meta', 'OS', 'AltGraph', 'CapsLock', 'Fn'].includes(k)) return null;
  return k.length > 1 ? k : null;
}

/** A keyboard event → its combo ("Mod+Shift+M"), or null for a modifier alone. `mac`: ⌘ is Mod. */
export function comboOf(e, mac = false) {
  const key = keyOf(e);
  if (!key) return null;
  const parts = [];
  if (mac ? e.metaKey : e.ctrlKey) parts.push('Mod');
  if (mac && e.ctrlKey) parts.push('Ctrl');
  if (!mac && e.metaKey) parts.push('Meta');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

/** Written the same way whatever order it was typed in ("Shift+Mod+m" → "Mod+Shift+M"); null if not one. */
export function normalize(combo) {
  const parts = String(combo || '').split('+').map(s => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  const key = parts.pop();
  const mods = parts.map(p => ({ cmd: 'Mod', command: 'Mod', control: 'Ctrl', ctrl: 'Ctrl', option: 'Alt', alt: 'Alt', shift: 'Shift', meta: 'Meta', super: 'Meta', win: 'Meta', mod: 'Mod' }[p.toLowerCase()] || p));
  if (mods.some(m => !MODS.includes(m)) || MODS.includes(key)) return null;
  const k = key.length === 1 ? (NAMED[key] || key.toUpperCase()) : key;
  return [...MODS.filter(m => mods.includes(m)), k].join('+');
}

/** Has Ctrl / ⌘ / Alt (works while typing; safe as a global shortcut). */
export const strong = (combo) => /(^|\+)(Mod|Ctrl|Alt|Meta)\+/.test(String(combo || ''));

/**
 * A combo you chose: fine, or why not. → null | 'empty' | 'needs_modifier' | 'reserved' | 'taken:<action>'
 * (Global ones need Ctrl / ⌘ / Alt: a plain letter would fire while you type in a game's chat.)
 */
export function checkCombo(action, combo, current) {
  const c = normalize(combo);
  if (!c) return 'empty';
  const a = actionOf(action);
  const bare = !strong(c) && !/^(Shift\+)?F([1-9]|1[0-9]|2[0-4])$/.test(c);
  if (bare && (a?.global || /^(Shift\+)?[A-Z0-9]$/.test(c))) return 'needs_modifier';
  if (['Mod+C', 'Mod+V', 'Mod+X', 'Mod+Z', 'Mod+A', 'Mod+Q', 'Mod+W', 'Mod+R', 'Mod+T', 'Alt+F4', 'Mod+Shift+Z', 'Mod+Y'].includes(c)) return 'reserved';
  for (const other of ACTIONS) {
    if (other.id !== action && current[other.id] === c) return `taken:${other.id}`;
  }
  return null;
}

/** Every action's combo now (yours over the defaults; null: none). Pure — tested. */
export function bindings(mine = {}, { desktop = false } = {}) {
  const out = {};
  for (const a of ACTIONS) {
    if (a.desktopOnly && !desktop) continue;
    const own = Object.prototype.hasOwnProperty.call(mine, a.id) ? mine[a.id] : undefined;
    out[a.id] = own === undefined ? a.def : (own ? normalize(own) : null);
  }
  return out;
}

/** The combo the system's way: "⌘⇧M" on a Mac, "Ctrl+Shift+M" elsewhere. */
export function display(combo, mac = false) {
  const c = normalize(combo);
  if (!c) return '';
  const parts = c.split('+');
  if (mac) {
    const sym = { Mod: '⌘', Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Meta: '⌘' };
    return parts.map(p => sym[p] || SHOW[p] || p).join('');
  }
  return parts.map(p => ({ Mod: 'Ctrl', Meta: 'Super' }[p] || SHOW[p] || p)).join('+');
}

/** For the desktop's global shortcuts (Tauri): "CommandOrControl+Shift+M". */
export function tauriAccelerator(combo) {
  const c = normalize(combo);
  if (!c) return null;
  const map = { Mod: 'CommandOrControl', Ctrl: 'Control', Alt: 'Alt', Shift: 'Shift', Meta: 'Super', Comma: 'Comma', Period: 'Period', Slash: 'Slash', Semicolon: 'Semicolon', Quote: 'Quote', BracketLeft: 'BracketLeft', BracketRight: 'BracketRight', Backslash: 'Backslash', Minus: 'Minus', Equal: 'Equal', Backquote: 'Backquote', Space: 'Space' };
  return c.split('+').map(p => map[p] || p).join('+');
}

// ── the listener ─────────────────────────────────────────────────────────
const g = typeof globalThis !== 'undefined' ? globalThis : {};
const handlers = new Map();   // action → Set(fn)
let current = bindings({}, {});
let keyboardSeen = false;
const keyboardSubs = new Set();
export const isMac = () => /Mac|iPhone|iPad/.test(String(g.navigator?.platform || g.navigator?.userAgent || ''));

/** Your bindings changed (Settings): the listener uses them at once. */
export function setBindings(b) { current = { ...b }; }
export const currentBindings = () => current;

/** fn() runs when `action`'s combo is pressed. → off. */
export function onShortcut(action, fn) {
  if (!handlers.has(action)) handlers.set(action, new Set());
  handlers.get(action).add(fn);
  return () => handlers.get(action)?.delete(fn);
}
/** Run an action's handlers (a key, or the desktop's global shortcut). `phase`: 'down' / 'up' for a held
 * action (push to talk). → whether anything handled it. */
export function fire(action, phase) {
  const set = handlers.get(action);
  if (!set?.size) return false;
  const list = [...set];
  try { list[list.length - 1](phase); } catch { /* the handler's own problem */ }
  return true;
}

/** The held action now (push to talk): { id, key } — released by its key going up, or the window losing focus. */
let held = null;
function release() { if (!held) return; const h = held; held = null; fire(h.id, 'up'); }

const typing = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ''));
/** A keydown → the action it is bound to (null: none, or typing a plain key in a field). Pure — tested. */
export function actionFor(e, b = current, mac = isMac()) {
  const combo = comboOf(e, mac);
  if (!combo) return null;
  if (typing(e.target) && !strong(combo)) return null;
  for (const [id, c] of Object.entries(b)) if (c && c === combo) return id;
  return null;
}

let recording = null;
/** Settings records a combo: the next keydown goes to cb (nothing fires meanwhile). → stop. */
export function recordNext(cb) { recording = cb; return () => { if (recording === cb) recording = null; }; }

function onKey(e) {
  if (!keyboardSeen && !typing(e.target)) { keyboardSeen = true; keyboardSubs.forEach(f => { try { f(); } catch { /* */ } }); }
  if (recording) {
    const combo = comboOf(e, isMac());
    if (e.key === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) { const r = recording; recording = null; e.preventDefault(); r(null); return; }
    if (!combo) return;
    e.preventDefault(); e.stopPropagation();
    const r = recording; recording = null; r(combo);
    return;
  }
  if (e.repeat) return;
  // Round 138: Esc closes what is open (a search) — also from inside its own text field.
  if (e.key === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && fire('escape')) { e.preventDefault(); e.stopPropagation(); return; }
  const id = actionFor(e);
  if (id && actionOf(id)?.hold) {
    if (held) return;
    if (fire(id, 'down')) { held = { id, key: keyOf(e) }; e.preventDefault(); e.stopPropagation(); }
    return;
  }
  if (id && fire(id)) { e.preventDefault(); e.stopPropagation(); }
}
function onKeyUp(e) {
  // The held key (not its modifiers: letting go of Ctrl first still holds until the key itself is up).
  if (held && keyOf(e) === held.key) { release(); e.preventDefault?.(); }
}

let installed = false;
/** Once, at start: the app's one keydown listener (web and desktop). */
export function installShortcuts() {
  if (installed || typeof g.addEventListener !== 'function' || !g.document) return;
  installed = true;
  g.addEventListener('keydown', onKey, true);
  g.addEventListener('keyup', onKeyUp, true);
  g.addEventListener('blur', release);
}

/** A keyboard: the web and the desktop always; elsewhere once one has been used. */
export function keyboardPresent({ web = false } = {}) {
  if (web) return true;
  return keyboardSeen;
}
export function onKeyboardSeen(fn) { keyboardSubs.add(fn); return () => keyboardSubs.delete(fn); }
export const __reset = () => { handlers.clear(); current = bindings({}, {}); keyboardSeen = false; recording = null; held = null; };
export const __key = onKey;
export const __keyUp = onKeyUp;
export const __blur = release;
