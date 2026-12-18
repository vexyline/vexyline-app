/**
 * "450 / 500" under a text field with a length limit — shown from 80 % of it,
 * red at the limit. A field that stops accepting text without saying so looked
 * broken ("it cuts silently").
 */
import React, { memo } from 'react';
import { Text } from 'react-native';
import { useTheme } from '../../theme';

function CharCount({ value, max, style }) {
  const c = useTheme().colors;
  const n = String(value || '').length;
  if (!max || n < max * 0.8) return null;
  const full = n >= max;
  return (
    <Text style={[{ fontSize: 11.5, alignSelf: 'flex-end', marginTop: 4, color: full ? c.danger : c.textGhost, fontVariant: ['tabular-nums'] }, style]}
      accessibilityLiveRegion="polite">
      {`${n} / ${max}`}
    </Text>
  );
}

export default memo(CharCount);
