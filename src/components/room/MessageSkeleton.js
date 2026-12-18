import React, { memo, useMemo } from 'react';
import { View } from 'react-native';

const COUNT = 10;
const HEIGHTS = [40, 40, 52, 52, 68, 80];   // weighted toward short bubbles

const pick = arr => arr[Math.floor(Math.random() * arr.length)];

/**
 * Generated once per mount, not per render: re-rolling the shapes on every
 * render would make the placeholder flicker while the page loads.
 *
 * `own` is not a coin flip — real conversations alternate more often than
 * chance, so each row leans away from the one before it.
 */
function buildRows() {
  const rows = [];
  let own = false;
  for (let i = 0; i < COUNT; i++) {
    own = Math.random() < 0.7 ? !own : own;
    rows.push({
      own,
      // Own messages skew shorter, as they tend to in practice.
      w: `${Math.round((own ? 32 : 46) + Math.random() * (own ? 34 : 40))}%`,
      h: pick(HEIGHTS),
    });
  }
  return rows;
}

function MessageSkeleton({ theme }) {
  const rows = useMemo(buildRows, []);

  return (
    // scaleY cancels the inverted list, so the shapes read top-down.
    <View style={{ paddingHorizontal: 12, paddingTop: 8, gap: 10, transform: [{ scaleY: -1 }] }}>
      {rows.map((r, i) => (
        <View key={i} style={{
          alignSelf: r.own ? 'flex-end' : 'flex-start',
          width: r.w, height: r.h, borderRadius: 16,
          backgroundColor: theme.colors.bgElevated, opacity: 0.5,
        }} />
      ))}
    </View>
  );
}

export default memo(MessageSkeleton);
