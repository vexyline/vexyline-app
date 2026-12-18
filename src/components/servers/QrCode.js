/** A QR code on screen (react-native-svg, one path) — white card, quiet zone. */
import React, { memo, useMemo } from 'react';
import { t as tx } from '../../i18n';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { qrMatrix, qrPath } from '../../services/server/qr';

/**
 * Round 98: `mark` — something drawn in the middle (the Vexyline logo on a wallet address); the code
 * is then made with the strongest error correction (H: 30% may be covered) and the middle kept clear.
 */
// Round 99: the logo's light line vanished on white — the mark now sits on a dark tile (with a white
// ring between the tile and the code, so the reader still sees the code's edge).
export const MARK_TILE = '#0E0F14';
function QrCode({ value, size = 220, mark = null, markBg = MARK_TILE }) {
  const { n, d } = useMemo(() => {
    try { const m = qrMatrix(value, mark ? 'H' : 'M'); return { n: m.length, d: qrPath(m) }; } catch { return { n: 0, d: '' }; }
  }, [value, mark]);
  if (!n) return null;
  const quiet = 4;
  const vb = n + quiet * 2;
  return (
    <View style={{ width: size, height: size, borderRadius: 14, overflow: 'hidden', backgroundColor: '#fff', alignSelf: 'center' }}
      accessibilityRole="image" accessibilityLabel={tx('servers.qrLabel', 'QR code')}>
      <Svg width={size} height={size} viewBox={`${-quiet} ${-quiet} ${vb} ${vb}`}>
        <Rect x={-quiet} y={-quiet} width={vb} height={vb} fill="#fff" />
        <Path d={d} fill="#000" />
      </Svg>
      {!!mark && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: size * 0.25, height: size * 0.25, borderRadius: size * 0.065, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: size * 0.21, height: size * 0.21, borderRadius: size * 0.05, backgroundColor: markBg, alignItems: 'center', justifyContent: 'center' }}>{mark}</View>
          </View>
        </View>
      )}
    </View>
  );
}

export default memo(QrCode);
