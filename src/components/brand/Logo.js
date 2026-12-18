/** The logo, themed. `size` in dp; colours from the theme (or neutral). */
import { t as tx } from '../../i18n';
import React, { memo } from 'react';
import Svg, { Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import { VIEWBOX, MARK, ACCENT, logoColors } from './logoPaths';

function Logo({ size = 24, theme, colors, style }) {
  const col = colors || logoColors(theme);
  return (
    <Svg width={size} height={size} viewBox={VIEWBOX} style={style} accessibilityRole="image" accessibilityLabel={tx('common.ui.logo.vexyline', 'Vexyline')}>
      {!!col.gradient && (
        <Defs>
          <LinearGradient id="vxMark" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={col.gradient.mark[0]} /><Stop offset="1" stopColor={col.gradient.mark[1]} />
          </LinearGradient>
          <LinearGradient id="vxSweep" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={col.gradient.accent[0]} /><Stop offset="1" stopColor={col.gradient.accent[1]} />
          </LinearGradient>
        </Defs>
      )}
      {MARK.map(d => <Path key={d.slice(0, 12)} d={d} fill={col.gradient ? 'url(#vxMark)' : col.mark} />)}
      <Path d={ACCENT} fill={col.gradient ? 'url(#vxSweep)' : col.accent} stroke={col.gradient ? 'none' : col.accent} strokeWidth={2} strokeMiterlimit={10} />
    </Svg>
  );
}

export default memo(Logo);
