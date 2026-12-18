/**
 * WHO "@" OFFERS FIRST (round 116) — "our handles tool that appears when we input @ should also work
 * intelligently and show the most probable result, even per server… some cache for it, so next time we
 * try to mention in this room or in this server it shows the most probable result right away".
 *
 * Every @handle you send is counted for this room, this server and overall, with the time; the
 * suggestions are ordered by it (this room counts most, then this server, then anywhere; recent
 * counts more than old), and a handle or name that STARTS with what you typed comes before one that
 * only contains it. Kept on this device, read once at start: the order is there at the first "@".
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'vx.mentions.rank.v1';
const MAX_KEYS = 400;          // scopes × handles kept
const HALF_LIFE_DAYS = 21;     // a mention three weeks old counts half
let book = {};                 // `${scope}|${handle}` → { n, at }
let loaded = false;
let saveTimer = null;

export async function loadMentionRank() {
  if (loaded) return;
  loaded = true;
  try { book = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') || {}; } catch { book = {}; }
}
loadMentionRank();

const HANDLE = /(^|[\s(>])@([A-Za-z0-9][\w.-]{0,39})(?=$|[\s),.!?;:])/g;
/** The @handles in a text (lowercase, once each; "@everyone" not). Pure — tested. */
export function handlesIn(text) {
  const out = new Set();
  for (const m of String(text || '').matchAll(HANDLE)) {
    const h = m[2].replace(/\.$/, '').toLowerCase();
    if (h && h !== 'everyone') out.add(h);
  }
  return [...out];
}

/** Count what a sent message mentions. Pure on `into` — tested. */
export function noteInto(into, text, { roomId = null, serverId = null, now = Date.now() } = {}) {
  const next = { ...into };
  for (const h of handlesIn(text)) {
    for (const scope of [roomId && `r:${roomId}`, serverId && `s:${serverId}`, 'all'].filter(Boolean)) {
      const k = `${scope}|${h}`;
      next[k] = { n: (next[k]?.n || 0) + 1, at: now };
    }
  }
  const keys = Object.keys(next);
  if (keys.length > MAX_KEYS) keys.sort((a, b) => next[a].at - next[b].at).slice(0, keys.length - MAX_KEYS).forEach(k => delete next[k]);
  return next;
}

export function noteMentions(text, scope) {
  if (!handlesIn(text).length) return;
  book = noteInto(book, text, scope);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { AsyncStorage.setItem(KEY, JSON.stringify(book)).catch(() => {}); }, 800);
}

const decay = (at, now) => 0.5 ** (Math.max(0, now - (at || 0)) / (HALF_LIFE_DAYS * 864e5));
/** A handle's weight here. Pure — tested. */
export function scoreOf(from, handle, { roomId = null, serverId = null, now = Date.now() } = {}) {
  const h = String(handle || '').toLowerCase();
  const w = (scope, k) => { const e = from[`${scope}|${h}`]; return e ? k * Math.log2(1 + e.n) * decay(e.at, now) : 0; };
  return (roomId ? w(`r:${roomId}`, 4) : 0) + (serverId ? w(`s:${serverId}`, 2) : 0) + w('all', 1);
}

/**
 * The suggestions in order for what was typed. `people`: [{ name, handle, isAssistant }]. Starts-with
 * before contains; then the weight; then the pool's own order. Pure — tested.
 */
export function rankMentions(people, q, scope = {}, from = book) {
  const low = String(q || '').toLowerCase();
  const starts = (p) => !low || [p.handle, p.name].some(x => String(x || '').toLowerCase().startsWith(low)
    || String(x || '').toLowerCase().split(/[\s._-]+/).some(w => w.startsWith(low)));
  const contains = (p) => [p.handle, p.name].some(x => String(x || '').toLowerCase().includes(low));
  return (people || []).map((p, i) => ({ p, i, s: starts(p) ? 2 : contains(p) ? 1 : 0, w: scoreOf(from, p.handle, scope) }))
    .filter(x => x.s > 0)
    .sort((a, b) => (b.s - a.s) || (b.w - a.w) || (a.i - b.i))
    .map(x => x.p);
}
