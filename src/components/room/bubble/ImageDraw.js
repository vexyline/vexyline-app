/**
 * Draw on an image — colours, widths, and MASKS (a separate layer that also
 * becomes a black-and-white mask PNG an assistant can hand to a script:
 * "blur the area I painted"). Strokes are kept in image fractions
 * (features/notebook/annotations.js), so they line up at any size.
 *
 * One finger draws; two fingers pinch to zoom and move the picture. Lines stay
 * sharp at any zoom (a Skia matrix).
 *
 * SMOOTH, on purpose:
 *  - the stroke being drawn is a shared value on the UI thread; it stays on
 *    screen until React has drawn it as a finished stroke (it used to be
 *    cleared first, so a stroke vanished for a moment when the finger lifted);
 *  - finished strokes are ONE Skia picture, not a node each;
 *  - the brush slider and the colour picker move shared values: no React
 *    render while you drag (the slider lagged); the choice lands on release.
 *
 * Layout:  top     ✕ cancel · undo · clear · (fit) · ✓ save
 *          bottom  one bar: mask · the colours you picked last · the picker · brush size
 *          above the bar, when open: the brush slider or the colour picker
 */
import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { View, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, ActivityIndicator } from 'react-native';
import { withSkia } from '../../../ui/skiaGate';
import { Image } from '../../../ui/LiveImage';
import { Canvas, Group, Path, Picture, Circle, LinearGradient, Skia, vec, createPicture, PaintStyle, StrokeCap, StrokeJoin } from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue, useDerivedValue, useAnimatedStyle, runOnJS, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { t as tx } from '../../../i18n';
import { fitRect, thin } from '../../../features/notebook/annotations';
import { recentColors, rememberColor } from '../../../features/notebook/drawColors';
import ColorPicker, { Track } from '../../ui/ColorPicker';

const MIN_W = 0.003;   // brush width, as a fraction of the image's width
const MAX_W = 0.08;
const MASK_INK = 'rgba(255, 0, 170, 0.45)';  // how a mask stroke looks while drawing
const MAX_ZOOM = 6;
const HUES = ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ff0000'];

// Remembered for the session: the next drawing starts with the same tools.
const last = { color: '#ff3b30', width: 0.015 };

function pathOf(points, rect) {
  const p = Skia.Path.Make();
  if (points.length < 2) return p;
  p.moveTo(rect.x + points[0] * rect.w, rect.y + points[1] * rect.h);
  for (let i = 2; i < points.length; i += 2) p.lineTo(rect.x + points[i] * rect.w, rect.y + points[i + 1] * rect.h);
  if (points.length === 2) p.lineTo(rect.x + points[0] * rect.w + 0.5, rect.y + points[1] * rect.h);
  return p;
}

/** All finished strokes as one picture (one draw call, not one node per stroke). */
function strokesPicture(strokes, rect, W, H) {
  return createPicture((cv) => {
    const paint = Skia.Paint();
    paint.setAntiAlias(true);
    paint.setStyle(PaintStyle.Stroke);
    paint.setStrokeCap(StrokeCap.Round);
    paint.setStrokeJoin(StrokeJoin.Round);
    for (const s of strokes) {
      if (!s.points?.length) continue;
      paint.setColor(Skia.Color(s.mask ? MASK_INK : s.color));
      paint.setStrokeWidth(Math.max(1, s.width * rect.w));
      cv.drawPath(pathOf(s.points, rect), paint);
    }
  }, Skia.XYWHRect(0, 0, W, H));
}

/** Saved strokes over the image (viewing, not editing). */
export const AnnotationOverlay = memo(withSkia(function AnnotationOverlay({ strokes, ratio, width, height }) {
  const rect = useMemo(() => fitRect(width, height, ratio), [width, height, ratio]);
  const pic = useMemo(() => (strokes?.length ? strokesPicture(strokes, rect, width, height) : null), [strokes, rect, width, height]);
  if (!pic) return null;
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Picture picture={pic} />
    </Canvas>
  );
}));

function ImageDraw({ uri, ratio, strokes: initial = [], onSave, onCancel, onReady }) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const rect = useMemo(() => fitRect(W, H, ratio), [W, H, ratio]);
  const [strokes, setStrokes] = useState(initial);
  const [colors, setColors] = useState(recentColors);
  const [color, setColor] = useState(last.color);
  const [width, setWidth] = useState(last.width);
  const [mask, setMask] = useState(false);
  const [panel, setPanel] = useState(null);              // 'size' | 'color' | null
  const [saving, setSaving] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  useEffect(() => { last.color = color; last.width = width; }, [color, width]);

  // Live tool values (UI thread): the slider and the picker move these.
  const colorSV = useSharedValue(color);
  const widthSV = useSharedValue((width - MIN_W) / (MAX_W - MIN_W));
  useEffect(() => { colorSV.value = color; }, [color, colorSV]);

  // ── Zoom: s (scale) and t (translation) around the screen's centre ──────────
  const s = useSharedValue(1);
  const tX = useSharedValue(0);
  const tY = useSharedValue(0);
  const s0 = useSharedValue(1);
  const fx = useSharedValue(0);   // content point under the fingers when the pinch began
  const fy = useSharedValue(0);
  const zooming = useSharedValue(false);
  const cx = W / 2; const cy = H / 2;

  // The stroke in progress: image fractions, on the UI thread.
  const cur = useSharedValue([]);
  // Finished strokes React has not drawn yet (point lists, oldest first). They
  // stay on screen until the picture has them — even if the next stroke starts
  // at once (clearing one shared "live" stroke on render used to cut the start
  // off a fast next stroke, and a cancelled gesture dropped a stroke).
  const pending = useSharedValue([]);
  const R = useSharedValue(rect);
  useEffect(() => { R.value = rect; }, [rect, R]);
  const toFrac = (x, y) => {
    'worklet';
    const px = cx + (x - cx - tX.value) / s.value;
    const py = cy + (y - cy - tY.value) / s.value;
    const r = R.value;
    return [Math.min(1, Math.max(0, (px - r.x) / r.w)), Math.min(1, Math.max(0, (py - r.y) / r.h))];
  };

  const commit = useCallback((points) => {
    if (points.length >= 2) setStrokes(st0 => [...st0, { color: mask ? '#ff00aa' : color, width, mask, points: thin(points) }]);
    else pending.modify((a) => { 'worklet'; a.shift(); return a; });
  }, [color, width, mask, pending]);
  // Strokes now in the picture leave the pending list (as many as were added).
  const drawnCount = React.useRef(strokes.length);
  useLayoutEffect(() => {
    const added = strokes.length - drawnCount.current;
    drawnCount.current = strokes.length;
    // NOT at once: the new picture reaches the screen a frame or two after
    // this commit (Skia's tree is applied on the UI thread later), and taking
    // the stroke off the live path first left NEITHER on screen for a moment —
    // the blink on release. Two frames later the picture has it.
    // (Never cancelled: a quick next stroke must not keep this one in both.)
    if (added > 0) requestAnimationFrame(() => requestAnimationFrame(() => pending.modify((a) => { 'worklet'; a.splice(0, added); return a; })));
    else if (added < 0) pending.value = [];   // undo / clear
  }, [strokes, pending]);
  const closePanel = useCallback(() => setPanel(null), []);

  const draw = Gesture.Pan().minDistance(0).maxPointers(1)
    .onBegin((e) => {
      if (zooming.value) return;
      cur.value = toFrac(e.x, e.y);
      runOnJS(closePanel)();
    })
    .onUpdate((e) => {
      if (zooming.value) return;
      const [x, y] = toFrac(e.x, e.y);
      cur.modify((a) => { 'worklet'; a.push(x, y); return a; });
    })
    // onFinalize, not onEnd: a gesture the system cancels still keeps its stroke.
    .onFinalize(() => {
      const pts = cur.value;
      cur.value = [];
      if (zooming.value || pts.length < 2) return;
      pending.modify((a) => { 'worklet'; a.push(pts); return a; });
      runOnJS(commit)(pts.slice());
    });

  const pinch = Gesture.Pinch()
    .onStart((e) => {
      zooming.value = true; cur.value = [];
      s0.value = s.value;
      // The content point under the fingers stays under them.
      fx.value = cx + (e.focalX - cx - tX.value) / s.value;
      fy.value = cy + (e.focalY - cy - tY.value) / s.value;
    })
    .onUpdate((e) => {
      if (e.numberOfPointers < 2) return;   // the last finger lifting: no jump
      const ns = Math.max(0.8, Math.min(MAX_ZOOM, s0.value * e.scale));
      s.value = ns;
      // Moving the fingers together pans: the focal point follows them.
      tX.value = e.focalX - cx - ns * (fx.value - cx);
      tY.value = e.focalY - cy - ns * (fy.value - cy);
    })
    .onEnd(() => {
      const ns = Math.max(1, s.value);
      const mx = Math.max(0, (ns - 1) * W / 2); const my = Math.max(0, (ns - 1) * H / 2);
      s.value = withTiming(ns, { duration: 160 });
      tX.value = withTiming(ns === 1 ? 0 : Math.max(-mx, Math.min(mx, tX.value)), { duration: 160 });
      tY.value = withTiming(ns === 1 ? 0 : Math.max(-my, Math.min(my, tY.value)), { duration: 160 });
      runOnJS(setZoomed)(ns > 1.02);
    })
    .onFinalize(() => { zooming.value = false; });
  const gestures = Gesture.Simultaneous(draw, pinch);
  const fit = useCallback(() => {
    s.value = withTiming(1, { duration: 180 }); tX.value = withTiming(0, { duration: 180 }); tY.value = withTiming(0, { duration: 180 });
    setZoomed(false);
  }, [s, tX, tY]);

  const matrix = useDerivedValue(() => {
    const m = Skia.Matrix();
    m.translate(cx + tX.value, cy + tY.value); m.scale(s.value, s.value); m.translate(-cx, -cy);
    return m;
  });
  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tX.value }, { translateY: tY.value }, { scale: s.value }],
  }));

  // The live stroke AND the finished ones waiting to be drawn, one path.
  const curPath = useDerivedValue(() => {
    const p = Skia.Path.Make(); const r = R.value;
    const add = (pts) => {
      if (pts.length < 2) return;
      p.moveTo(r.x + pts[0] * r.w, r.y + pts[1] * r.h);
      for (let i = 2; i < pts.length; i += 2) p.lineTo(r.x + pts[i] * r.w, r.y + pts[i + 1] * r.h);
      if (pts.length === 2) p.lineTo(r.x + pts[0] * r.w + 0.5, r.y + pts[1] * r.h);
    };
    const waiting = pending.value;
    for (let k = 0; k < waiting.length; k++) add(waiting[k]);
    add(cur.value);
    return p;
  });
  const curWidth = useDerivedValue(() => Math.max(1, (MIN_W + widthSV.value * (MAX_W - MIN_W)) * R.value.w));
  const curColor = useDerivedValue(() => colorSV.value);
  const pic = useMemo(() => strokesPicture(strokes, rect, W, H), [strokes, rect, W, H]);

  // The brush icon's dot follows the slider live.
  const dotStyle = useAnimatedStyle(() => {
    const d = 8 + widthSV.value * 18;
    return { width: d, height: d, borderRadius: d / 2 };
  });
  const sizeDot = useAnimatedStyle(() => {
    const d = Math.max(4, (MIN_W + widthSV.value * (MAX_W - MIN_W)) * 300);
    return { width: d, height: d, borderRadius: d / 2, backgroundColor: mask ? '#ff00aa' : colorSV.value };
  });

  const pickColor = (cc) => { setMask(false); setColor(cc); setPanel(null); };
  const onWidthEnd = useCallback((f) => setWidth(MIN_W + f * (MAX_W - MIN_W)), []);
  const onCustom = useCallback((hex) => { setMask(false); setColor(hex); setColors(rememberColor(hex)); }, []);
  const save = async () => {
    setSaving(true);
    try { await onSave(strokes); } finally { setSaving(false); }
  };
  const panelW = W - 24 - 28;

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, imageStyle]} pointerEvents="none">
        {/* Ready = the photo is drawn: the viewer underneath can stop showing it. */}
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain"
          onLoadEnd={() => requestAnimationFrame(() => onReady?.())} />
      </Animated.View>
      <GestureDetector gesture={gestures}>
        <Canvas style={StyleSheet.absoluteFill}>
          <Group matrix={matrix}>
            <Picture picture={pic} />
            <Path path={curPath} style="stroke" strokeWidth={curWidth} strokeCap="round" strokeJoin="round" color={mask ? MASK_INK : curColor} />
          </Group>
        </Canvas>
      </GestureDetector>

      {/* Top: cancel · edits · save */}
      <View style={[st.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Pressable onPress={onCancel} hitSlop={10} style={st.round} accessibilityLabel={tx('common.cancel', 'Cancel')}>
          <Feather name="x" size={20} color="#fff" />
        </Pressable>
        <View style={st.group}>
          <Pressable onPress={() => setStrokes(x => x.slice(0, -1))} disabled={!strokes.length} hitSlop={8} style={[st.groupBtn, !strokes.length && st.off]}
            accessibilityLabel={tx('room.draw.undo', 'Undo')}><Feather name="corner-up-left" size={18} color="#fff" /></Pressable>
          <Pressable onPress={() => setStrokes([])} disabled={!strokes.length} hitSlop={8} style={[st.groupBtn, !strokes.length && st.off]}
            accessibilityLabel={tx('room.draw.clear', 'Clear')}><Feather name="trash-2" size={17} color="#fff" /></Pressable>
          {zoomed && (
            <Pressable onPress={fit} hitSlop={8} style={st.groupBtn} accessibilityLabel={tx('room.draw.fit', 'Fit to screen')}>
              <Feather name="minimize-2" size={17} color="#fff" />
            </Pressable>
          )}
        </View>
        <Pressable onPress={save} disabled={saving} hitSlop={10} style={[st.round, st.saveBtn]} accessibilityLabel={tx('common.save', 'Save')}>
          {saving ? <ActivityIndicator size="small" color="#fff" /> : <Feather name="check" size={21} color="#fff" />}
        </Pressable>
      </View>

      {/* Above the bar: the brush slider or the colour picker */}
      {panel === 'size' && (
        <View style={[st.panel, { bottom: insets.bottom + 86 }]}>
          <View style={st.sizeRow}>
            <View style={{ flex: 1 }}>
              <Track sv={widthSV} onEnd={onWidthEnd}>
                <View style={st.rail} />
              </Track>
            </View>
            <View style={st.sizeBox}><Animated.View style={sizeDot} /></View>
          </View>
          <Text style={st.panelHint}>{tx('room.draw.sizeHint', 'Brush size')}</Text>
        </View>
      )}
      {panel === 'color' && (
        <View style={[st.panel, { bottom: insets.bottom + 86 }]}>
          <ColorPicker initial={color} width={panelW} onLive={colorSV} onPick={onCustom} hint={tx('room.draw.customColor', 'Your colour')} hintColor="rgba(255,255,255,0.75)" />
        </View>
      )}

      {/* Bottom: one bar */}
      <View style={[st.tools, { bottom: insets.bottom + 14 }]}>
        <Pressable onPress={() => { setMask(m => !m); setPanel(null); }} style={[st.toolBtn, mask && st.maskOn]}
          accessibilityRole="switch" accessibilityState={{ checked: mask }} accessibilityLabel={tx('room.draw.mask', 'Mask')}>
          <Feather name="crop" size={18} color="#fff" />
        </Pressable>
        <View style={st.divider} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.colors} style={{ flex: 1 }}>
          {colors.map(cc => {
            const on = !mask && cc.toLowerCase() === String(color).toLowerCase();
            return (
              <Pressable key={cc} onPress={() => pickColor(cc)} accessibilityLabel={cc} hitSlop={4}
                style={[st.swatch, { backgroundColor: cc, borderColor: on ? '#fff' : 'rgba(255,255,255,0.3)', borderWidth: on ? 3 : 1 }]} />
            );
          })}
        </ScrollView>
        {/* The picker: always last, always there. */}
        <Pressable onPress={() => { setMask(false); setPanel(p => (p === 'color' ? null : 'color')); }}
          accessibilityLabel={tx('room.draw.pickColor', 'Pick a colour')} hitSlop={6} style={st.customWrap}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Canvas style={st.customRing}>
              <Circle cx={15} cy={15} r={15}>
                <LinearGradient start={vec(0, 0)} end={vec(30, 30)} colors={HUES} />
              </Circle>
            </Canvas>
          </View>
          <View pointerEvents="none" style={[st.customInner, { borderColor: panel === 'color' ? '#fff' : 'transparent' }]}>
            <Feather name="plus" size={12} color="#fff" />
          </View>
        </Pressable>
        <View style={st.divider} />
        <Pressable onPress={() => setPanel(p => (p === 'size' ? null : 'size'))} style={[st.toolBtn, panel === 'size' && st.toolOn]}
          accessibilityLabel={tx('room.draw.width', 'Line width')}>
          <Animated.View style={[{ backgroundColor: mask ? '#ff00aa' : color, borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' }, dotStyle]} />
        </Pressable>
      </View>
      {mask && !panel && (
        <Text style={[st.hint, { bottom: insets.bottom + 80 }]} pointerEvents="none">
          {tx('room.draw.maskHint', 'Paint the area — it becomes a mask the assistant can use')}
        </Text>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  top: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  saveBtn: { backgroundColor: '#0a84ff' },
  group: { flexDirection: 'row', gap: 2, height: 42, paddingHorizontal: 4, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center' },
  groupBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
  tools: { position: 'absolute', left: 12, right: 12, height: 58, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, borderRadius: 29, backgroundColor: 'rgba(0,0,0,0.62)' },
  toolBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  toolOn: { backgroundColor: 'rgba(255,255,255,0.14)' },
  maskOn: { backgroundColor: MASK_INK, borderWidth: 1, borderColor: '#ff00aa' },
  divider: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: 'rgba(255,255,255,0.3)' },
  colors: { alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  swatch: { width: 30, height: 30, borderRadius: 15 },
  customWrap: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  customRing: { width: 30, height: 30 },
  customInner: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  panel: { position: 'absolute', left: 12, right: 12, padding: 14, gap: 10, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.78)' },
  panelHint: { color: 'rgba(255,255,255,0.75)', fontSize: 12 },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sizeBox: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  rail: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
  knob: { position: 'absolute', left: 0, width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', borderWidth: 2, borderColor: 'rgba(0,0,0,0.35)' },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  preview: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#fff' },
  hint: { position: 'absolute', left: 24, right: 24, textAlign: 'center', color: 'rgba(255,255,255,0.85)', fontSize: 12.5 },
});

// Round 143: on the web drawn once CanvasKit is in (ui/skiaGate) — its place kept until then.
export default withSkia(ImageDraw, () => <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' }}><ActivityIndicator color="#fff" /></View>);
