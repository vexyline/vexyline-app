/**
 * The Notebook as a graph — a MODE of the Notebook screen (list ↔ graph),
 * drawn with Skia on the GPU.
 *
 * EVERY FRAME ON THE UI THREAD, NOTHING RE-RECORDED AT REST
 *  - Links: one picture in world coordinates on the camera matrix, hairline
 *    strokes (1 px at any zoom) — the GPU does the rest.
 *  - Dots, labels, the selection and the pulse ring: one picture built every
 *    frame by a worklet from the camera's shared values. Dots and labels keep
 *    a fixed on-screen size; labels never overlap (a cell grid per frame) and
 *    move WITH the graph while you hold — nothing flickers or lags behind.
 *    (Re-recording when a gesture ended was what made text flicker and the
 *    view jump at the end.)
 *  - Only what is on screen is drawn and labelled.
 *  - Gestures: a pinch cancels camera animations; a pan that outlives a pinch
 *    is re-based (it used to resume from its old start: the jump at the end).
 *  - The graph appears with a short fade-and-grow; the pulse ring eases from
 *    wherever it is when you tap quickly.
 *  - Layout in the Rust core when linked (services/notebookGraph).
 */
import { afterInteractions } from '../../utils/afterInteractions';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import LogoLoader from '../brand/LogoLoader';
import { View, Text, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { Canvas, Group, Picture, createPicture, Skia, PaintStyle } from '@shopify/react-native-skia';
import { skiaFont } from '../../ui/skiaFonts';
import { withSkia } from '../../ui/skiaGate';
import Animated, {
  useAnimatedStyle,
  useSharedValue, useDerivedValue, withTiming, withRepeat, withSequence, Easing, runOnJS, cancelAnimation,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import { artifactKind, typeLabel } from '../../features/notebook/artifactKind';
import { notebookGraph, cachedNotebookGraph, onNotebookGraphChange, isNotebookGraphUpdating, nodeAt, WORLD } from '../../services/notebookGraph';
import { screenRadius } from '../../features/notebook/graphSnapshot';

const EASE = { duration: 260, easing: Easing.out(Easing.cubic) };
const MAX_K = 6;
const STATUS_SPACE = 8 + 28 + 10;   // the status line at the top, and a gap
const CELL_W = 64; const CELL_H = 16;   // label collision grid (screen px)

/**
 * Mounted early (Notebook idle): the first Skia canvas and font lookup are
 * the slow part of the first switch to graph mode — done before it.
 */
function SkiaWarmupDrawn() {
  useMemo(() => { try { skiaFont(12.5, '600'); skiaFont(11, '400'); } catch { /* warm-up only */ } }, []);
  return <Canvas style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} pointerEvents="none" />;
}

function makePaint(color, { stroke = null, alpha = 1 } = {}) {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  if (alpha !== 1) p.setAlphaf(alpha);
  if (stroke !== null) { p.setStyle(PaintStyle.Stroke); p.setStrokeWidth(stroke); }
  return p;
}

/** Seeded random points joined to their nearest neighbours: a static, organic-looking network. */
function backdropPicture(w, h, color, seed0 = 9) {
  let seed = seed0;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pts = [];
  const count = Math.round((w * h) / 5200);
  for (let i = 0; i < count; i++) pts.push([rnd() * w, rnd() * h, 1 + rnd() * 2.2]);
  const line = makePaint(color, { stroke: 0.6, alpha: 0.11 });
  const dot = makePaint(color, { alpha: 0.15 });
  return createPicture((cv) => {
    const path = Skia.Path.Make();
    pts.forEach(([x, y], i) => {
      const near = pts.map(([a, b], j) => [j, (a - x) ** 2 + (b - y) ** 2]).filter(([j]) => j !== i).sort((p, q) => p[1] - q[1]).slice(0, 3);
      near.forEach(([j, d2]) => { if (j > i && d2 < 150 * 150) { path.moveTo(x, y); path.lineTo(pts[j][0], pts[j][1]); } });
    });
    cv.drawPath(path, line);
    pts.forEach(([x, y, r]) => cv.drawCircle(x, y, r, dot));
  }, Skia.XYWHRect(0, 0, w, h));
}

function GraphView({ artifacts, visibleIds, theme, tr, bottomInset = 0, lift = null, onOpenArtifact, active = true, busy = false }) {
  // The folder strip slid away: bottom overlays come back down by as much
  // (bottomInset counts the strip; the graph's box ends that much lower).
  const zeroLift = useSharedValue(0);
  const liftSV = lift || zeroLift;
  const liftStyle = useAnimatedStyle(() => ({ transform: [{ translateY: liftSV.value }] }));
  const c = theme.colors;
  const [drawn, setDrawn] = useState(() => cachedNotebookGraph(artifacts, visibleIds));
  const [stage, setStage] = useState(drawn ? null : { stage: 'read', done: 0, total: 1 });
  const [updating, setUpdating] = useState(isNotebookGraphUpdating());
  const [focus, setFocus] = useState(null);
  const [area, setArea] = useState({ w: 360, h: 560 });
  const [loading, setLoading] = useState(!drawn);    // building what is shown now: nothing of the old graph stays
  const [measured, setMeasured] = useState(false);   // a real layout arrived (fit only then)
  const [cardH, setCardH] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(t); }, []);

  const byArtifact = useMemo(() => new Map(artifacts.map(a => [a.id, a])), [artifacts]);
  const artOf = useCallback(n => (n?.type === 'artifact' ? byArtifact.get(n.owner || n.ref) : null), [byArtifact]);
  const colorOf = useCallback(n => (n.type === 'artifact' ? artifactKind(artOf(n)?.type, theme).color : c.accent), [artOf, theme, c.accent]);

  const build = useCallback((signal) => notebookGraph(artifacts, visibleIds, {
    signal, onProgress: (sg, d, t) => { if (!signal?.aborted) setStage({ stage: sg, done: d, total: t }); },
  }).then((d) => { if (!signal?.aborted) { setDrawn(d); setStage(null); } }).catch(() => setStage(null)), [artifacts, visibleIds]);
  useEffect(() => {
    if (!active) return undefined;   // hidden (list mode): rebuild when shown
    const ctl = new AbortController();
    const cached = cachedNotebookGraph(artifacts, visibleIds);
    if (cached) { setDrawn(cached); setStage(null); setLoading(false); return () => ctl.abort(); }
    // A folder opened, a filter changed (round 60): the old nodes go at once and the loader
    // stands where they were — not the previous folder's graph under a status line.
    setLoading(true); setFocus(null);
    const task = afterInteractions(() => build(ctl.signal).finally(() => { if (!ctl.signal.aborted) setLoading(false); }));
    return () => { ctl.abort(); task.cancel(); };
  }, [artifacts, visibleIds, build, active]);
  // Hidden (list mode, another tab): no rebuild — it happens when shown again.
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => onNotebookGraphChange((what) => {
    if (what === 'updating') setUpdating(true);
    else if (what === 'idle') setUpdating(false);
    else if (what === 'changed' && activeRef.current) build();
  }), [build]);

  // ── Skia resources (JS thread, once) ────────────────────────────────────
  // The app's text: the system font, theme colours (as in every list).
  const fonts = useMemo(() => ({ entry: skiaFont(12.5, '600'), topic: skiaFont(11, '400') }), []);
  const ink = useMemo(() => ({
    bg: makePaint(c.bgBase), topicRing: makePaint(c.accent, { stroke: 1.5 }), meRing: makePaint(c.textPrimary, { stroke: 2 }),
    veil: makePaint(c.bgBase, { alpha: 0.72 }), focusLink: makePaint(c.accent, { stroke: 1.8 }), pulse: makePaint(c.accent, { stroke: 2 }),
    // Labels: no drop shadow — a thin outline in the OPPOSITE tone of the
    // text (light outline round dark text, dark round light), drawn under it.
    text: makePaint(c.textPrimary), text2: makePaint(c.textSecondary), outline: makePaint(c.bgBase, { stroke: 3, alpha: 0.9 }),
  }), [c]);

  // The scene as flat arrays the UI thread reads every frame.
  const scene = useSharedValue(null);
  const linksPic = useMemo(() => {
    if (!drawn) return null;
    return createPicture((cv) => {
      const path = Skia.Path.Make();
      for (const l of drawn.links) {
        const a = drawn.pos.get(l.a); const b = drawn.pos.get(l.b);
        if (a && b) { path.moveTo(a.x, a.y); path.lineTo(b.x, b.y); }
      }
      cv.drawPath(path, makePaint(c.textGhost, { stroke: 0, alpha: 0.35 }));   // stroke 0 = hairline: 1 px at any zoom
    }, Skia.XYWHRect(0, 0, WORLD, WORLD));
  }, [drawn, c.textGhost]);
  const indexOfId = useMemo(() => (drawn ? new Map(drawn.nodes.map((n, i) => [n.id, i])) : new Map()), [drawn]);
  // The scene AND its colours are built together (round 36 B1): the colours
  // used to be a separate memo, emptied when the data changed and filled
  // later — the frame worklet then drew dots with a missing paint (a native
  // crash after deleting an entry, or after the graph was rebuilt for a
  // server's Library while it stayed mounted).
  const built = useMemo(() => {
    if (!drawn) return null;
    const cols = new Map();
    const paints = [];
    const indexOf = (col) => { if (!cols.has(col)) { cols.set(col, paints.length); paints.push(makePaint(col)); } return cols.get(col); };
    const ns = drawn.nodes;
    const x = []; const y = []; const r = []; const entry = []; const col = []; const title = []; const tw = []; const rank = [];
    ns.forEach((n) => {
      const p = drawn.pos.get(n.id) || { x: 0, y: 0 };
      const e = n.type === 'artifact';
      const t = String(n.title || '').slice(0, 28);
      x.push(p.x); y.push(p.y); r.push(screenRadius(drawn, n)); entry.push(e);
      col.push(indexOf(colorOf(n))); title.push(t);
      tw.push((e ? fonts.entry : fonts.topic).measureText(t).width);
      rank.push((drawn.degree.get(n.id) || 0) + (e ? 1000 : 0));
    });
    // Best-connected first: the label pass walks this order.
    const order = ns.map((_, i) => i).sort((a, b) => rank[b] - rank[a]);
    return { n: ns.length, x, y, r, entry, col, title, tw, order, paints };
  }, [drawn, colorOf, fonts]);
  useEffect(() => { scene.value = built; }, [built, scene]);
  // ── camera ───────────────────────────────────────────────────────────────
  const k = useSharedValue(1); const ox = useSharedValue(0); const oy = useSharedValue(0);
  const k0 = useSharedValue(1); const ox0 = useSharedValue(0); const oy0 = useSharedValue(0);
  const fx0 = useSharedValue(0); const fy0 = useSharedValue(0); const s0 = useSharedValue(1);
  const pinching = useSharedValue(false); const rebase = useSharedValue(false);
  const minK = useSharedValue(0.05);
  const bounds = useSharedValue([0, 0, 1, 1]);
  const W = useSharedValue(area.w); const H = useSharedValue(area.h);
  useEffect(() => { W.value = area.w; H.value = area.h; }, [area, W, H]);
  // Selection → indices the frame worklet reads.
  const focusIdx = useSharedValue(-1);
  const focusNear = useSharedValue([]);
  // ── labels: WHICH ones is decided at rest (stable while you move) ───────
  // Re-deciding every frame made labels pop in and out as nodes crossed the
  // collision grid — the flicker. Now the set is chosen when the camera
  // rests (and when the data or the selection changes); frames only move it.
  const labelSet = useSharedValue([]);
  const chooseLabels = useCallback((kk, a, b) => {
    const s = scene.value;
    if (!s) { labelSet.value = []; return; }
    const w = area.w; const h = area.h;
    const cols = Math.ceil(w / CELL_W) + 1; const rows = Math.ceil(h / CELL_H) + 1;
    const taken = new Uint8Array(cols * rows);
    const claim = (x, y, tw, force) => {
      const c0 = Math.max(0, Math.floor(x / CELL_W)); const c1 = Math.min(cols - 1, Math.floor((x + tw) / CELL_W));
      const r0 = Math.max(0, Math.floor((y - 9) / CELL_H)); const r1 = Math.min(rows - 1, Math.floor((y + 5) / CELL_H));
      if (!force) for (let cx = c0; cx <= c1; cx++) for (let ry = r0; ry <= r1; ry++) if (taken[ry * cols + cx]) return false;
      for (let cx = c0; cx <= c1; cx++) for (let ry = r0; ry <= r1; ry++) taken[ry * cols + cx] = 1;
      return true;
    };
    const visible = (i) => { const X = a + kk * s.x[i]; const Y = b + kk * s.y[i]; return X > 0 && X < w && Y > 0 && Y < h; };
    const pickOne = (i, force) => claim(a + kk * s.x[i] + s.r[i] + 5, b + kk * s.y[i] + 4, s.tw[i], force);
    const out = [];
    const fi = focusIdx.value;
    if (fi >= 0) {
      if (pickOne(fi, true)) out.push(fi);
      for (const i of focusNear.value) { if (out.length >= 41) break; if (visible(i) && pickOne(i, false)) out.push(i); }
    } else {
      const cap = kk < 0.5 ? 14 : kk < 1 ? 26 : 40;
      for (let o = 0; o < s.n && out.length < cap; o++) {
        const i = s.order[o];
        if (!s.entry[i] && kk < 1.2) continue;
        if (visible(i) && pickOne(i, false)) out.push(i);
      }
    }
    labelSet.value = out;
  }, [scene, area, labelSet, focusIdx, focusNear]);
  // At rest after any move, and when the data or the selection changes.
  // One frame later: the selection and scene effects (declared below) have run by then.
  useEffect(() => {
    const t = requestAnimationFrame(() => chooseLabels(k.value, ox.value, oy.value));
    return () => cancelAnimationFrame(t);
  }, [drawn, focus, area, chooseLabels]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!drawn?.nodes.length) return;
    let x1 = Infinity; let y1 = Infinity; let x2 = -Infinity; let y2 = -Infinity;
    drawn.pos.forEach((p) => { x1 = Math.min(x1, p.x); x2 = Math.max(x2, p.x); y1 = Math.min(y1, p.y); y2 = Math.max(y2, p.y); });
    bounds.value = [x1, y1, x2, y2];
  }, [drawn, bounds]);

  const stopAll = () => { 'worklet'; cancelAnimation(k); cancelAnimation(ox); cancelAnimation(oy); };
  const moveTo = useCallback((kk, a, b, animated = true) => {
    stopAll();
    if (!animated) { k.value = kk; ox.value = a; oy.value = b; chooseLabels(kk, a, b); return; }
    k.value = withTiming(kk, EASE); oy.value = withTiming(b, EASE);
    ox.value = withTiming(a, EASE, (done) => { if (done) runOnJS(chooseLabels)(kk, a, b); });
  }, [k, ox, oy, chooseLabels]); // eslint-disable-line react-hooks/exhaustive-deps
  const fit = useCallback((animated = true) => {
    if (!drawn?.nodes.length) return;
    const [x1, y1, x2, y2] = bounds.value;
    const h = area.h - bottomInset; const pad = 60;
    const kk = Math.min(area.w / (x2 - x1 + pad * 2), h / (y2 - y1 + pad * 2), 2.2);
    minK.value = kk * 0.6;
    moveTo(kk, area.w / 2 - ((x1 + x2) / 2) * kk, h / 2 - ((y1 + y2) / 2) * kk, animated);
  }, [drawn, area, bottomInset, bounds, minK, moveTo]);

  // The graph appears: a short fade-and-grow instead of a jump.
  const appear = useSharedValue(0);
  // Fit to WHAT IS SHOWN, each time it changes (opening a folder or searching
  // swapped the nodes while the camera stayed on the old ones: an empty screen).
  const fittedFor = useRef(null);
  useEffect(() => {
    if (drawn?.nodes.length && ready && measured && fittedFor.current !== drawn) {
      fittedFor.current = drawn; fit(false);
      appear.value = 0; appear.value = withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) });
    }
  }, [drawn, ready, measured, fit, appear]);

  const centerOn = useCallback((id) => {
    const p = drawn?.pos.get(id); if (!p) return;
    const kk = Math.max(k.value, 1.1);
    moveTo(kk, area.w / 2 - p.x * kk, area.h * 0.36 - p.y * kk);
  }, [drawn, area, k, moveTo]);

  useEffect(() => {
    if (!drawn || !focus) { focusIdx.value = -1; focusNear.value = []; chooseLabels(k.value, ox.value, oy.value); return; }
    focusIdx.value = indexOfId.get(focus) ?? -1;
    focusNear.value = [...(drawn.neighbors.get(focus) || [])]
      .sort((a, b) => (drawn.degree.get(b) || 0) - (drawn.degree.get(a) || 0)).slice(0, 60)
      .map(id => indexOfId.get(id)).filter(i => i != null);
    // Re-chosen right away for the new selection (and again when the camera rests).
    chooseLabels(k.value, ox.value, oy.value);
  }, [drawn, focus, indexOfId, focusIdx, focusNear]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = useCallback((id) => { setFocus(id); if (id) centerOn(id); }, [centerOn]);
  const onTap = useCallback((x, y, a, b, kk) => {
    if (!drawn) return;
    const id = nodeAt(drawn, (x - a) / kk, (y - b) / kk, 24 / kk);
    setFocus(cur => (id && id !== cur ? id : null));
  }, [drawn]);

  const clamp = (v, lo, hi) => { 'worklet'; return Math.min(hi, Math.max(lo, v)); };
  // Only if the view left the graph: ease back. Nothing else moves at rest.
  const settle = () => {
    'worklet';
    const [x1, y1, x2, y2] = bounds.value;
    const a = clamp(ox.value, W.value / 2 - x2 * k.value, W.value / 2 - x1 * k.value);
    const b = clamp(oy.value, H.value / 2 - y2 * k.value, H.value / 2 - y1 * k.value);
    const kk = k.value;
    if (a !== ox.value || b !== oy.value) {
      oy.value = withTiming(b, EASE);
      ox.value = withTiming(a, EASE, (done) => { if (done) runOnJS(chooseLabels)(kk, a, b); });
    } else runOnJS(chooseLabels)(kk, a, b);
  };
  const gesture = Gesture.Simultaneous(
    Gesture.Pinch()
      // e.scale is measured from where the fingers first TOUCHED, not from
      // where the pinch was recognised — already 1.05–1.15 at onStart. Using it
      // as-is made the zoom jump by that much the moment a pinch began.
      .onStart((e) => { stopAll(); pinching.value = true; k0.value = k.value; ox0.value = ox.value; oy0.value = oy.value; fx0.value = e.focalX; fy0.value = e.focalY; s0.value = e.scale || 1; })
      .onUpdate((e) => {
        // As a finger lifts, the last update's focal point jumps to the other
        // finger: applying it moved the view (the "teleport" on release).
        if (e.numberOfPointers < 2) return;
        const kk = clamp(k0.value * (e.scale / s0.value), minK.value, MAX_K);
        ox.value = e.focalX - ((fx0.value - ox0.value) / k0.value) * kk;
        oy.value = e.focalY - ((fy0.value - oy0.value) / k0.value) * kk;
        k.value = kk;
      })
      .onEnd(() => { pinching.value = false; rebase.value = true; settle(); }),
    Gesture.Pan().maxPointers(2)
      .onStart(() => { stopAll(); ox0.value = ox.value; oy0.value = oy.value; rebase.value = false; })
      .onUpdate((e) => {
        if (pinching.value) return;   // the pinch owns the camera
        // A pan that outlives a pinch continues from HERE (it used to jump back to its own start).
        if (rebase.value) { rebase.value = false; ox0.value = ox.value - e.translationX; oy0.value = oy.value - e.translationY; }
        ox.value = ox0.value + e.translationX; oy.value = oy0.value + e.translationY;
      })
      .onEnd(() => { if (!pinching.value) settle(); }),
    Gesture.Tap().maxDistance(8).onEnd((e) => { runOnJS(onTap)(e.x, e.y, ox.value, oy.value, k.value); }),
  );

  // THE MOUSE WHEEL ZOOMS (round 77, the web): around the pointer, like a pinch there. A trackpad's
  // two-finger scroll moves the view. The names are chosen again once the wheel rests.
  const canvasBox = useRef(null);
  const wheelRest = useRef(null);
  useEffect(() => {
    const el = canvasBox.current;
    if (Platform.OS !== 'web' || !el?.addEventListener) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const fx = e.clientX - r.left; const fy = e.clientY - r.top;
      stopAll();
      // A mouse wheel (lines, or whole steps of 40+ px) or a trackpad pinch (ctrlKey) zooms.
      const zoom = e.ctrlKey || e.deltaMode !== 0 || (Math.abs(e.deltaX) < 1 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 40);
      if (zoom) {
        const k0v = k.value;
        const kk = clamp(k0v * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), minK.value, MAX_K);
        ox.value = fx - ((fx - ox.value) / k0v) * kk;
        oy.value = fy - ((fy - oy.value) / k0v) * kk;
        k.value = kk;
      } else { ox.value -= e.deltaX; oy.value -= e.deltaY; }
      clearTimeout(wheelRest.current);
      wheelRest.current = setTimeout(() => chooseLabels(k.value, ox.value, oy.value), 180);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => { el.removeEventListener('wheel', onWheel); clearTimeout(wheelRest.current); };
  });

  // The pulse eases from wherever it is (fast taps used to snap it back to big).
  const pulse = useSharedValue(1);
  useEffect(() => {
    cancelAnimation(pulse);
    pulse.value = focus
      ? withSequence(withTiming(1, { duration: 140 }), withRepeat(withSequence(withTiming(1.6, { duration: 520 }), withTiming(1, { duration: 520 })), 3))
      : withTiming(1, { duration: 140 });
  }, [focus, pulse]);

  const camera = useDerivedValue(() => { const m = Skia.Matrix(); m.translate(ox.value, oy.value); m.scale(k.value, k.value); return m; });
  const linksOpacity = useDerivedValue(() => appear.value);

  // ── the frame: dots, labels, selection, pulse — on the UI thread ────────
  const frame = useDerivedValue(() => {
    const s = scene.value;
    const kk = k.value; const a = ox.value; const b = oy.value; const w = W.value; const h = H.value;
    // Indices chosen for an older scene (labels, the selection) may point past
    // this one for a frame: drop them, never draw a missing node.
    const n0 = s ? s.n : 0;
    const grow = appear.value; const fi0 = focusIdx.value; const fi = fi0 < n0 ? fi0 : -1;
    const near = focusNear.value.filter(i => i < n0); const pz = pulse.value;
    return createPicture((cv) => {
      if (!s) return;
      // The paints travel WITH the scene: never one scene's indices into another's colours.
      const pp = s.paints || [];
      const fill = (i) => pp[s.col[i]] || ink.text2;
      const sx = (i) => a + kk * s.x[i];
      const sy = (i) => b + kk * s.y[i];
      const onScreen = (X, Y, m) => X > -m && X < w + m && Y > -m && Y < h + m;
      // dots
      for (let i = 0; i < s.n; i++) {
        const X = sx(i); const Y = sy(i);
        if (!onScreen(X, Y, 20)) continue;
        const r = s.r[i] * grow;
        if (s.entry[i]) cv.drawCircle(X, Y, r, fill(i));
        else { cv.drawCircle(X, Y, r, ink.bg); cv.drawCircle(X, Y, r, ink.topicRing); }
      }
      // labels: the set chosen at rest, at their live positions
      const set = labelSet.value;
      const drawLabel = (i, strong) => {
        if (i >= s.n || typeof s.title[i] !== 'string') return;
        const X = sx(i) + s.r[i] + 5; const Y = sy(i) + 4;
        if (!onScreen(X, Y, 120)) return;
        const font = s.entry[i] ? fonts.entry : fonts.topic;
        cv.drawText(s.title[i], X, Y, ink.outline, font);
        cv.drawText(s.title[i], X, Y, s.entry[i] || strong ? ink.text : ink.text2, font);
      };
      if (fi >= 0) {
        // the selection: veil, its links, its neighbours, their names
        cv.drawRect(Skia.XYWHRect(0, 0, w, h), ink.veil);
        const path = Skia.Path.Make();
        for (let j = 0; j < near.length; j++) { path.moveTo(sx(fi), sy(fi)); path.lineTo(sx(near[j]), sy(near[j])); }
        cv.drawPath(path, ink.focusLink);
        for (let j = 0; j < near.length; j++) {
          const i = near[j]; const r = s.r[i];
          if (s.entry[i]) cv.drawCircle(sx(i), sy(i), r, fill(i));
          else { cv.drawCircle(sx(i), sy(i), r, ink.bg); cv.drawCircle(sx(i), sy(i), r, ink.topicRing); }
        }
        const r = s.r[fi] + 2;
        cv.drawCircle(sx(fi), sy(fi), r, s.entry[fi] ? fill(fi) : ink.bg);
        cv.drawCircle(sx(fi), sy(fi), r, ink.meRing);
        // the pulse ring, in screen pixels
        ink.pulse.setAlphaf(Math.max(0, 2 - pz));
        cv.drawCircle(sx(fi), sy(fi), 18 * pz, ink.pulse);
        // The selected node's name ALWAYS (the chosen set may still be the
        // previous selection's for a moment), then its neighbours' — never
        // names left over from another node.
        drawLabel(fi, true);
        for (let j = 0; j < set.length; j++) if (set[j] !== fi && near.includes(set[j])) drawLabel(set[j], false);
      } else if (grow > 0.6) {
        for (let j = 0; j < set.length; j++) drawLabel(set[j], false);
      }
    }, Skia.XYWHRect(0, 0, w, h));
  });

  // A new random field each time graph mode is first opened (kept while it stays mounted).
  const [seed] = useState(() => 1 + Math.floor(Math.random() * 2147483000));
  const backdrop = useMemo(() => backdropPicture(area.w, area.h, c.textGhost, seed), [area, c.textGhost, seed]);

  const [legendOpen, setLegendOpen] = useState(false);
  const legendTypes = useMemo(() => {
    if (!drawn) return [];
    const seen = new Map();
    drawn.nodes.forEach((n) => { if (n.type === 'artifact') { const a = artOf(n); if (a && !seen.has(a.type)) seen.set(a.type, colorOf(n)); } });
    return [...seen.entries()];
  }, [drawn, artOf, colorOf]);
  const focused = focus && drawn ? drawn.byId.get(focus) : null;
  // Legend and Fit — and the "how to read" card above them — a standard gap above the node card.
  const toolsBottom = (focused && cardH ? 10 + cardH + 12 : 14) + bottomInset;
  const focusedArt = artOf(focused);
  // The card fits between the buttons and the status line at the top (it ran
  // off the screen and under the count when the folder strip was in, or a
  // node card pushed it up); its rows scroll inside.
  const legendMax = Math.max(120, area.h - (toolsBottom + 42 + 10) - STATUS_SPACE);
  const connections = useMemo(() => (focus && drawn ? [...(drawn.neighbors.get(focus) || [])].map(id => drawn.byId.get(id)).filter(Boolean)
    .sort((a, b) => (drawn.degree.get(b.id) || 0) - (drawn.degree.get(a.id) || 0)) : []), [focus, drawn]);
  const shownConnections = useMemo(() => connections.slice(0, 24), [connections]);
  const entries = drawn ? drawn.nodes.filter(n => n.type === 'artifact').length : 0;
  const status = stage
    ? (stage.stage === 'layout'
      ? tr('notebook.graph.arranging', 'Arranging {{done}} of {{total}}…', { done: stage.done, total: stage.total })
      : tr('notebook.graph.reading', 'Reading the map…'))
    : updating ? tr('notebook.graph.updating', 'Updating the map in the background…')
      : drawn ? tr('notebook.graph.count', '{{n}} entries · {{l}} links', { n: entries, l: drawn.links.length }) : '';

  // A folder or filter change in the screen (`busy`) shows the same loading picture as building the
  // graph: no old graph, no stale count, no small spinner on top (round 68).
  const covering = loading || !!busy;
  return (
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => {
      // Hidden (list mode: display none) lays out at 0×0 — ignore it: a fit to
      // a zero-sized area collapsed the graph to a point (empty with a folder open).
      const { width: lw, height: lh } = e.nativeEvent.layout;
      if (lw < 20 || lh < 20) return;
      setArea(a => (Math.abs(a.w - lw) < 1 && Math.abs(a.h - lh) < 1 ? a : { w: lw, h: lh }));
      setMeasured(true);
    }}>
      {covering && (
        <View style={[StyleSheet.absoluteFill, st.center, { paddingBottom: bottomInset }]} pointerEvents="none">
          <LogoLoader size={72} theme={theme} />
        </View>
      )}
      {!covering && <View style={[st.status, { backgroundColor: c.bgElevated, borderColor: c.border }]} pointerEvents="none">
        {(stage || updating) && <View style={[st.live, { backgroundColor: c.accent }]} />}
        <Text style={{ fontSize: 12, color: c.textSecondary }} numberOfLines={1}>{status}</Text>
        {stage?.stage === 'layout' && stage.total > 0 && (
          <View style={[st.bar, { backgroundColor: c.border }]}><View style={{ width: `${Math.round((stage.done / stage.total) * 100)}%`, height: 3, backgroundColor: c.accent }} /></View>
        )}
      </View>}

      {!drawn || !ready || covering ? null : !drawn.nodes.length ? (
        <View style={st.center}><Text style={{ color: c.textGhost }}>{tr('notebook.graph.empty', 'Nothing to show with these filters.')}</Text></View>
      ) : (
        <GestureDetector gesture={gesture}>
          <View ref={canvasBox} style={StyleSheet.absoluteFill} collapsable={false}>
            <Canvas style={StyleSheet.absoluteFill}>
              <Picture picture={backdrop} />
              {!!linksPic && <Group matrix={camera} opacity={linksOpacity}><Picture picture={linksPic} /></Group>}
              <Picture picture={frame} />
            </Canvas>
          </View>
        </GestureDetector>
      )}

      {!!drawn?.nodes.length && !covering && (
        <Animated.View style={[st.tools, { bottom: toolsBottom }, liftStyle]} pointerEvents="box-none">
          <Pressable onPress={() => setLegendOpen(v => !v)} style={[st.legend, { backgroundColor: c.bgElevated, borderColor: c.border }]} accessibilityLabel={tr('notebook.graph.legend', 'How to read the graph')}>
            <View style={[st.dot, { backgroundColor: c.llm || c.accent }]} /><Text style={[st.legendTxt, { color: c.textSecondary }]}>{tr('notebook.graph.entry', 'entry')}</Text>
            <View style={[st.dot, { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: c.accent }]} /><Text style={[st.legendTxt, { color: c.textSecondary }]}>{tr('notebook.graph.topic', 'topic')}</Text>
            <Feather name="help-circle" size={14} color={c.textGhost} />
          </Pressable>
          <Pressable onPress={() => { setFocus(null); fit(); }} style={[st.round, { backgroundColor: c.bgElevated, borderColor: c.border }]} accessibilityLabel={tr('notebook.graph.fit', 'Fit to screen')}>
            <Feather name="maximize" size={17} color={c.textSecondary} />
          </Pressable>
        </Animated.View>
      )}

      {!!focused && !covering && (
        <Animated.View onLayout={e => setCardH(e.nativeEvent.layout.height)} style={[st.card, { backgroundColor: c.bgElevated, borderColor: c.border, bottom: 10 + bottomInset }, liftStyle]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15.5, fontWeight: '800', color: c.textPrimary }} numberOfLines={2}>{focused.title}</Text>
              <Text style={{ fontSize: 12, color: c.textGhost }}>
                {focusedArt ? typeLabel(focusedArt.type) : tr('notebook.graph.topic', 'topic')} · {tr('notebook.graph.links', '{{n}} connections', { n: connections.length })}
              </Text>
            </View>
            {!!focusedArt && (
              <Pressable onPress={() => onOpenArtifact?.(focusedArt.id)} style={[st.open, { backgroundColor: c.accent }]}>
                <Text style={{ color: c.bgBase, fontWeight: '800' }}>{tr('notebook.actions.open', 'Open')}</Text>
              </Pressable>
            )}
            <Pressable hitSlop={10} onPress={() => setFocus(null)} accessibilityLabel={tr('common.close', 'Close')}><Feather name="x" size={18} color={c.textGhost} /></Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingTop: 10 }}>
            {shownConnections.map(n => (
              <Pressable key={n.id} onPress={() => pick(n.id)} style={[st.chip, { borderColor: c.border, backgroundColor: c.bgBase }]}>
                <Feather name={n.type === 'artifact' ? 'file-text' : 'hash'} size={12} color={c.textGhost} />
                <Text style={{ fontSize: 12.5, color: c.textPrimary, maxWidth: 160 }} numberOfLines={1}>{n.title}</Text>
              </Pressable>
            ))}
            {connections.length > shownConnections.length && (
              <Text style={{ alignSelf: 'center', fontSize: 12, color: c.textGhost }}>{tr('notebook.graph.more', '+{{n}} more', { n: connections.length - shownConnections.length })}</Text>
            )}
          </ScrollView>
        </Animated.View>
      )}

      {/* The legend stays while you tap nodes — it only moves up with the buttons. */}
      {legendOpen && (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <Animated.View style={[st.legendCard, { backgroundColor: c.bgElevated, borderColor: c.border, bottom: toolsBottom + 42 + 10, maxHeight: legendMax }, liftStyle]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[st.legendTitle, { color: c.textPrimary, flex: 1 }]}>{tr('notebook.graph.legend', 'How to read the graph')}</Text>
              <Pressable onPress={() => setLegendOpen(false)} hitSlop={10} accessibilityLabel={tr('common.close', 'Close')}>
                <Feather name="x" size={17} color={c.textGhost} />
              </Pressable>
            </View>
            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false}>
            {legendTypes.map(([type, col]) => (
              <View key={type} style={st.legendRow}><View style={[st.dot, { backgroundColor: col }]} /><Text style={[st.legendLine, { color: c.textSecondary }]}>{typeLabel(type)}</Text></View>
            ))}
            <View style={st.legendRow}><View style={[st.dot, { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: c.accent }]} /><Text style={[st.legendLine, { color: c.textSecondary }]}>{tr('notebook.graph.legendTopic', 'A topic, name or term two or more entries share')}</Text></View>
            <View style={st.legendRow}><View style={[st.line, { backgroundColor: c.textGhost }]} /><Text style={[st.legendLine, { color: c.textSecondary }]}>{tr('notebook.graph.legendLink', 'A line: the entry mentions that topic, or links to that entry')}</Text></View>
            <View style={st.legendRow}><Feather name="maximize-2" size={12} color={c.textGhost} /><Text style={[st.legendLine, { color: c.textSecondary }]}>{tr('notebook.graph.legendSize', 'Bigger dot: more connections')}</Text></View>
            <View style={st.legendRow}><Feather name="type" size={12} color={c.textGhost} /><Text style={[st.legendLine, { color: c.textSecondary }]}>{tr('notebook.graph.legendLabels', 'Names: the best-connected on screen; zoom in to see more')}</Text></View>
            <View style={st.legendRow}><Feather name="mouse-pointer" size={12} color={c.textGhost} /><Text style={[st.legendLine, { color: c.textSecondary }]}>{tr('notebook.graph.legendTap', 'Tap a dot to see what it connects to; tap empty space to clear')}</Text></View>
            </ScrollView>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  status: { position: 'absolute', top: 8, alignSelf: 'center', zIndex: 2, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 28, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  live: { width: 7, height: 7, borderRadius: 4 },
  bar: { width: 54, height: 3, borderRadius: 2, overflow: 'hidden' },
  ring: { position: 'absolute', left: 0, top: 0, width: 36, height: 36, borderRadius: 18, borderWidth: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, height: 30, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth },
  tools: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 32, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  legendTxt: { fontSize: 11.5, marginRight: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  line: { width: 14, height: 1.5, borderRadius: 1 },
  legendCard: { position: 'absolute', left: 12, right: 12, padding: 14, gap: 8, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, elevation: 8 },
  legendTitle: { fontSize: 14, fontWeight: '800', marginBottom: 2 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendLine: { flex: 1, fontSize: 12.5 },
  round: { width: 42, height: 42, borderRadius: 21, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  card: { position: 'absolute', left: 12, right: 12, padding: 14, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  open: { paddingHorizontal: 16, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});

// Round 143: on the web drawn once CanvasKit is in (ui/skiaGate) — its place kept until then.
export const SkiaWarmup = withSkia(SkiaWarmupDrawn);
export default withSkia(GraphView, () => <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><LogoLoader /></View>);
