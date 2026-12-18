/**
 * The colour picker on the web (round 73): the same square and hue bar as
 * ColorPicker.js, drawn with CSS gradients and pointer events — Skia's
 * CanvasKit is not loaded in the web app, so the native picker drew nothing.
 * Same props: `initial`, `width`, `height`, `onLive` (a shared value that
 * follows the colour), `onPick(hex)` on release, `hint`, `hintColor`.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { hsvHex, hexHsv } from '../../features/notebook/drawColors';

const HUES = 'linear-gradient(to right,#ff0000,#ffff00,#00ff00,#00ffff,#0000ff,#ff00ff,#ff0000)';
const clamp = (x) => Math.max(0, Math.min(1, x));

/** Follows one pointer from press to release over an element; `at(x, y)` gets 0..1 positions. */
function usePointer(at, end) {
  const el = useRef(null);
  const move = (e) => {
    const r = el.current?.getBoundingClientRect();
    if (!r) return;
    at(clamp((e.clientX - r.left) / Math.max(1, r.width)), clamp((e.clientY - r.top) / Math.max(1, r.height)));
  };
  return {
    ref: el,
    onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); move(e); },
    onPointerMove: (e) => { if (e.buttons) move(e); },
    onPointerUp: (e) => { e.currentTarget.releasePointerCapture?.(e.pointerId); end?.(); },
  };
}

/** A horizontal 0..1 slider on a SHARED VALUE; `onEnd(v)` once, on release. */
export function Track({ sv, onEnd, children, height = 28 }) {
  const [v, setV] = useState(() => sv?.value ?? 0);
  const p = usePointer((x) => { if (sv) sv.value = x; setV(x); }, () => onEnd?.(sv ? sv.value : v));
  return (
    <div {...p} style={{ position: 'relative', height, display: 'flex', flexDirection: 'column', justifyContent: 'center', touchAction: 'none', cursor: 'pointer' }}>
      {children}
      <div style={{ ...knob, top: (height - 22) / 2, left: `calc(${v * 100}% - 11px)` }} />
    </div>
  );
}

export default function ColorPicker({ initial = '#7B6EF6', width, height = 150, onLive = null, onPick, hint = null, hintColor = '#888' }) {
  const start = useMemo(() => hexHsv(initial), [initial]);
  const [c, setC] = useState({ h: start.h / 360, s: start.s, v: start.v });
  const now = useRef(c);
  const set = useCallback((next) => {
    now.current = { ...now.current, ...next };
    setC(now.current);
    if (onLive) onLive.value = hsvHex(now.current.h * 360, now.current.s, now.current.v);
  }, [onLive]);
  const done = useCallback(() => { const k = now.current; onPick?.(hsvHex(k.h * 360, k.s, k.v)); }, [onPick]);
  const sq = usePointer((x, y) => set({ s: x, v: 1 - y }), done);
  const bar = usePointer((x) => set({ h: x }), done);
  const hex = hsvHex(c.h * 360, c.s, c.v);
  return (
    <View style={{ gap: 12 }}>
      <div {...sq} style={{
        position: 'relative', width, height, borderRadius: 10, touchAction: 'none', cursor: 'crosshair',
        background: `linear-gradient(to bottom, rgba(0,0,0,0), #000), linear-gradient(to right, #fff, ${hsvHex(c.h * 360, 1, 1)})`,
      }}>
        <div style={{ position: 'absolute', left: c.s * width - 9, top: (1 - c.v) * height - 9, width: 18, height: 18, borderRadius: 9, border: '3px solid #fff', boxSizing: 'border-box', pointerEvents: 'none' }} />
      </div>
      <div {...bar} style={{ position: 'relative', width, height: 26, display: 'flex', alignItems: 'center', touchAction: 'none', cursor: 'pointer' }}>
        <div style={{ width: '100%', height: 14, borderRadius: 7, background: HUES }} />
        <div style={{ ...knob, top: 2, left: c.h * width - 11 }} />
      </div>
      {!!hint && (
        <View style={st.previewRow}>
          <View style={[st.preview, { backgroundColor: hex }]} />
          <Text style={{ color: hintColor, fontSize: 12 }}>{hint}</Text>
        </View>
      )}
    </View>
  );
}

const knob = { position: 'absolute', width: 22, height: 22, borderRadius: 11, background: '#fff', border: '2px solid rgba(0,0,0,0.35)', boxSizing: 'border-box', pointerEvents: 'none' };

const st = StyleSheet.create({
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  preview: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#fff' },
});
