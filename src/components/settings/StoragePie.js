/**
 * A donut of where the app's space goes: one solid filled segment per part,
 * edge to edge (no strokes, no gaps — round 40 A7), the total in the middle.
 *
 * SVG, not Skia: a Skia canvas gets its surface a frame or more after the
 * view appears, so coming back to Data and storage showed the numbers with
 * an empty space where the chart belonged. An SVG draws in the same frame as
 * the text beside it.
 */
import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { sweeps } from '../../utils/ringSweeps';

const rad = (d) => (d * Math.PI) / 180;
/** A filled ring segment (outer arc out, inner arc back) — no stroke, so neighbours meet exactly. */
function sectorPath(cx, cy, ro, ri, startDeg, sweepDeg) {
  if (sweepDeg >= 359.99) {
    // Whole ring: two halves each way, even-odd keeps the hole.
    const ring = (r) => `M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy} Z`;
    return `${ring(ro)} ${ring(ri)}`;
  }
  // Round 181: each arc in two halves (never over 180°). One part of nearly the whole ring made an arc
  // whose two ends almost met — WebKitGTK (the Linux desktop app) then drew the ring with its left side
  // cut flat.
  const a0 = rad(startDeg); const a1 = rad(startDeg + sweepDeg); const am = (a0 + a1) / 2;
  const p = (r, a) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M ${p(ro, a0)} A ${ro} ${ro} 0 0 1 ${p(ro, am)} A ${ro} ${ro} 0 0 1 ${p(ro, a1)} `
    + `L ${p(ri, a1)} A ${ri} ${ri} 0 0 0 ${p(ri, am)} A ${ri} ${ri} 0 0 0 ${p(ri, a0)} Z`;
}



function StoragePie({ parts, size = 180, stroke = 24, centerTop, centerBottom, theme }) {
  const c = theme.colors;
  const total = parts.reduce((n, p) => n + p.bytes, 0);
  const r = (size - stroke) / 2;
  const arcs = useMemo(() => {
    const shown = parts.filter(p => p.bytes > 0);
    const ro = size / 2; const ri = size / 2 - stroke;
    const share = sweeps(shown.map(p => p.bytes));
    let start = -90;
    return shown.map((p, i) => {
      const sweep = share[i];
      // A hair of overlap into the next part so antialiasing leaves no seam.
      const d = sectorPath(size / 2, size / 2, ro, ri, start, i < shown.length - 1 ? Math.min(360, sweep + 0.4) : sweep);
      start += sweep;
      return { id: p.id, d, color: p.color };
    });
  }, [parts, total, size, stroke]);
  return (
    <View style={{ width: size, height: size, alignSelf: 'center' }}>
      <Svg width={size} height={size}>
        {total === 0 || arcs.length === 0
          ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.border} strokeWidth={stroke} fill="none" />
          : arcs.map(a => <Path key={a.id} d={a.d} fill={a.color} fillRule="evenodd" />)}
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
        <Text style={{ fontSize: 20, fontWeight: '800', color: c.textPrimary }}>{centerTop}</Text>
        {/* Round 181: inside the hole — "973.5 MB allowed more" ran over the ring. */}
        {!!centerBottom && <Text numberOfLines={2} style={{ fontSize: 12, color: c.textGhost, marginTop: 2, maxWidth: size - stroke * 2 - 16, textAlign: 'center' }}>{centerBottom}</Text>}
      </View>
    </View>
  );
}

export default memo(StoragePie);
