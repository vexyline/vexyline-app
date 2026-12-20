/**
 * HOW A CALL IS LAID OUT (round 137 — "the call screen should look appropriately for widescreen
 * devices … various users connected or only two … a lot of users and we want to display only some
 * of them … or keep displaying only who talks … like a good VoIP app nowadays"). Pure — tested.
 *
 *   alone       you, large
 *   two         the other person large, you small in a corner (picture in picture)
 *   a few       a grid sized to the screen: as many columns as make the tiles largest, 16:9 on a
 *               wide screen, near-square on a phone held upright
 *   many        the grid shows as many as stay readable — whoever spoke last, shares, has a camera or
 *               is pinned first — and a "+N" tile for the rest
 *   a screen    shared screens and pinned people take the stage; everyone else in a strip beside it
 *               (below it on a narrow screen)
 *   speaker     (a mode you choose) whoever speaks on the stage, the rest in the strip — the speaker
 *               changes only after ~1.2 s of silence, so a cough doesn't flip the picture
 *
 * Modes: 'auto' (the above), 'grid' (always tiles), 'speaker'.
 */

export const MODES = ['auto', 'grid', 'speaker'];
export const nextLayout = (mode) => MODES[(MODES.indexOf(mode) + 1) % MODES.length] || 'auto';
const GAP = 10;
export const HOLD_MS = 1200;

/** The grid whose tiles are largest for n tiles in w × h at this aspect (w / h of a tile). */
export function bestGrid(n, w, h, aspect) {
  let best = { cols: 1, rows: Math.max(1, n), tileW: 0, tileH: 0 };
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const rows = Math.ceil(n / cols);
    const byW = (w - GAP * (cols - 1)) / cols;
    const byH = ((h - GAP * (rows - 1)) / rows) * aspect;
    const tileW = Math.floor(Math.min(byW, byH));
    if (tileW > best.tileW) best = { cols, rows, tileW, tileH: Math.floor(tileW / aspect) };
  }
  return best;
}

/** The most tiles that stay at least `min` wide in w × h. */
export function maxTiles(w, h, aspect, min) {
  let n = 1;
  while (n < 49 && bestGrid(n + 1, w, h, aspect).tileW >= min) n += 1;
  return n;
}

/**
 * Who matters most now: pinned, sharing a screen, speaking, spoke lately, has a camera, then as they
 * joined. You stay in view (last of the first ones) in a big call — seeing yourself is how you know
 * your camera works. → keys in order.
 */
export function rank(people, { pinned = null, lastSpoke = {}, speaking = new Set(), me = null } = {}) {
  const score = (p) => (p.key === pinned ? 1e15 : 0) + (p.screen ? 1e14 : 0) + (speaking.has(p.key) ? 1e13 : 0)
    + (lastSpoke[p.key] || 0) / 1e3 + (p.cam ? 1e5 : 0);
  return people.map((p, i) => ({ p, i, s: score(p) }))
    .sort((a, b) => (b.s - a.s) || (a.i - b.i)).map(x => x.p.key)
    .filter(k => k !== me).concat(people.some(p => p.key === me) ? [me] : []);
}

/** The first `k` of `order`, you always among them — then in `stable` order (tiles don't jump about
 * when someone else speaks; only who is shown changes). */
function keepMe(order, k, me, stable = order) {
  const pick = new Set(!me || !order.includes(me) ? order.slice(0, k) : [...order.filter(x => x !== me).slice(0, Math.max(0, k - 1)), me]);
  return stable.filter(x => pick.has(x));
}

/**
 * The speaker on the stage: whoever speaks; the one before stays until they've been quiet for
 * HOLD_MS (no flicker). state: { key, quietSince }. Pure — tested. → the next state.
 */
export function nextSpeaker(state, speakingKeys, now, me = null) {
  const talking = [...speakingKeys].filter(k => k !== me);
  const cur = state?.key || null;
  if (cur && talking.includes(cur)) return { key: cur, quietSince: null };
  if (cur && state.quietSince == null) return { key: cur, quietSince: now };
  if (cur && now - state.quietSince < HOLD_MS) return state;
  if (talking.length) return { key: talking[0], quietSince: null };
  return cur ? state : { key: null, quietSince: null };
}

/**
 * The layout. people: [{ key, cam, screen }] (you included, `me` your key); w × h: the room for
 * tiles. → { kind: 'grid' | 'duo' | 'stage', tiles: [{ key, x, y, w, h, small? }], more: n,
 *           pip: key | null }
 */
export function layoutCall({ people, me = null, w, h, mode = 'auto', pinned = null, speaker = null, lastSpoke = {}, speaking = new Set(), wide = w >= 720 }) {
  const n = people.length;
  if (!n || w <= 0 || h <= 0) return { kind: 'grid', tiles: [], more: 0, pip: null };
  const aspect = w >= h ? 16 / 9 : 0.9;
  const byKey = new Map(people.map(p => [p.key, p]));
  // Your own screen (its own tile since round 139) is not put on your stage: you know what you share.
  const sharing = people.filter(p => p.screen && p.key !== me && ownerOf(p.key) !== me).map(p => p.key);
  const others = people.filter(p => p.key !== me);
  // Round 138 ("the display mode changes in the Linux app but not in the browser on a computer"): a tile
  // clicked with a mouse pinned it, and a pin outranked every mode — Grid now means everyone tiled.
  const stageKey = (mode !== 'grid' && pinned && byKey.has(pinned) && pinned)
    || (mode !== 'grid' && sharing[0])
    || (mode === 'speaker' && ((speaker && byKey.has(speaker) && speaker) || others[0]?.key))
    || null;

  // Two people (auto): the other large, you in a corner.
  if (!stageKey && mode === 'auto' && n === 2 && others.length === 1) {
    return { kind: 'duo', tiles: [{ key: others[0].key, x: 0, y: 0, w, h }], more: 0, pip: me };
  }

  if (stageKey) {
    const rest = rank(people.filter(p => p.key !== stageKey), { pinned, lastSpoke, speaking, me });
    const side = wide && w / h > 1.1;
    // The strip: thumbnails beside the stage (wide) or under it (narrow).
    const thumbW = side ? Math.min(240, Math.max(150, Math.floor(w * 0.18))) : Math.min(180, Math.max(110, Math.floor(w * 0.3)));
    const thumbH = Math.floor(thumbW * (side ? 9 / 16 : 0.75));
    const stripLen = rest.length ? (side ? thumbW + GAP : thumbH + GAP) : 0;
    const stage = side ? { x: 0, y: 0, w: w - stripLen, h } : { x: 0, y: 0, w, h: h - stripLen };
    const room = side ? Math.max(1, Math.floor((h + GAP) / (thumbH + GAP))) : Math.max(1, Math.floor((w + GAP) / (thumbW + GAP)));
    const joined = people.map(p => p.key).filter(k => k !== stageKey);
    const shown = rest.length > room ? keepMe(rest, room - 1, me, joined) : joined;
    const more = rest.length - shown.length;
    const tiles = [{ key: stageKey, ...stage }];
    shown.forEach((key, i) => tiles.push(side
      ? { key, x: w - thumbW, y: i * (thumbH + GAP), w: thumbW, h: thumbH, small: true }
      : { key, x: i * (thumbW + GAP), y: h - thumbH, w: thumbW, h: thumbH, small: true }));
    if (more > 0) {
      const i = shown.length;
      tiles.push(side ? { key: '+more', x: w - thumbW, y: i * (thumbH + GAP), w: thumbW, h: thumbH, small: true }
        : { key: '+more', x: i * (thumbW + GAP), y: h - thumbH, w: thumbW, h: thumbH, small: true });
    }
    return { kind: 'stage', tiles, more, pip: null };
  }

  // The grid: as many as stay readable, the most relevant first, "+N" for the rest.
  const min = wide ? 200 : 140;
  const fit = maxTiles(w, h, aspect, min);
  const order = rank(people, { pinned, lastSpoke, speaking, me });
  const shown = n > fit ? keepMe(order, Math.max(1, fit - 1), me, people.map(p => p.key)) : people.map(p => p.key);
  const more = n - shown.length;
  const count = shown.length + (more > 0 ? 1 : 0);
  const g = bestGrid(count, w, h, aspect);
  const usedW = g.cols * g.tileW + (g.cols - 1) * GAP;
  const usedH = g.rows * g.tileH + (g.rows - 1) * GAP;
  const x0 = Math.floor((w - usedW) / 2);
  const y0 = Math.floor((h - usedH) / 2);
  const keys = more > 0 ? [...shown, '+more'] : shown;
  const tiles = keys.map((key, i) => {
    const row = Math.floor(i / g.cols);
    const inRow = row === g.rows - 1 ? count - row * g.cols : g.cols;   // the last row, centred
    const rowX = x0 + Math.floor(((g.cols - inRow) * (g.tileW + GAP)) / 2);
    return { key, x: rowX + (i % g.cols) * (g.tileW + GAP), y: y0 + row * (g.tileH + GAP), w: g.tileW, h: g.tileH };
  });
  return { kind: 'grid', tiles, more, pip: null };
}

/**
 * CAMERA AND SCREEN AT THE SAME TIME (round 139). Someone who shares a screen with the camera on
 * becomes two tiles: their face (`key`) and their screen (`key#screen`, which takes the stage like any
 * shared screen). Only for those whose screen really comes separately (`twoVideos`: keys) — an older
 * app sends the screen in place of the camera, and stays one tile. Pure — tested.
 */
export const SCREEN = '#screen';
export function screenKey(key) { return `${key}#screen`; }
export function isScreenKey(key) { return typeof key === 'string' && key.endsWith('#screen'); }
export function ownerOf(key) { return isScreenKey(key) ? key.slice(0, -'#screen'.length) : key; }

export function splitScreens(people, twoVideos = new Set()) {
  const out = [];
  for (const p of people) {
    if (p.screen && p.cam && twoVideos.has(p.key)) {
      out.push({ ...p, screen: false });
      out.push({ ...p, key: screenKey(p.key), cam: false, screen: true });
    } else out.push(p);
  }
  return out;
}
