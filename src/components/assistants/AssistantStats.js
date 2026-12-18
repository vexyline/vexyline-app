/**
 * AssistantStats — what answered in this room, and what it cost.
 *
 * One line per model that actually took a turn here, read from the snapshots
 * written by contextManager.runTurn. This is the user-facing half of the
 * snapshot system: model provenance is tracked always, so it should be
 * visible always, not only when something goes wrong.
 *
 * Loaded on demand (the sheet is mounted lazily anyway) and never awaited by
 * the sheet's first frame — an empty block is correct until the query lands.
 *
 * "≈" marks estimated counts: on-device engines don't report token usage, so
 * those rows are computed from text length rather than pretending to be exact.
 */
import { t as tx } from '../../i18n';
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

import { useTheme } from '../../theme';
import useT from '../../i18n/useT';
import { roomStats } from '../../db/snapshots';

const fmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n || 0));

export default function AssistantStats({ roomId }) {
  const theme = useTheme();
  const t = useT();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let alive = true;
    roomStats(roomId)
      .then(r => alive && setRows(r))
      .catch(() => alive && setRows([]));
    return () => { alive = false; };
  }, [roomId]);

  if (rows === null) {
    return (
      <View style={s.loading}>
        <ActivityIndicator size="small" color={theme.colors.textGhost} />
      </View>
    );
  }
  if (!rows.length) return null;

  const totalIn = rows.reduce((n, r) => n + r.tokensIn, 0);
  const totalOut = rows.reduce((n, r) => n + r.tokensOut, 0);
  const anyEstimated = rows.some(r => r.estimated);

  return (
    <View style={s.wrap}>
      <Text style={[s.label, { color: theme.colors.textGhost }]}>
        {t('room.info.models', 'Models used here')}
      </Text>
      <View style={[s.card, { backgroundColor: theme.colors.bgElevated }]}>
        {rows.map((r, i) => (
          <View
            key={`${r.provider}:${r.model}:${i}`}
            style={[
              s.row,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
            ]}
          >
            <Feather
              name={r.provider === 'local' ? 'smartphone' : 'cloud'}
              size={14}
              color={theme.colors.textSecondary}
            />
            <View style={s.body}>
              <Text style={[s.model, { color: theme.colors.textPrimary }]} numberOfLines={1}>
                {r.model || r.provider}
              </Text>
              <Text style={[s.meta, { color: theme.colors.textGhost }]}>
                {t('room.info.turns', '{{turns}} replies', { turns: r.turns })}
                {r.latencyMs ? tx('assistant.ui.assistantStats.v0SAvg', ' · {{v0}}s avg', { v0: (r.latencyMs / 1000).toFixed(1) }) : ''}
              </Text>
            </View>
            <Text style={[s.tokens, { color: theme.colors.textSecondary }]}>
              {r.estimated ? '≈' : ''}{fmt(r.tokensIn)} {tx('assistant.ui.assistantStats.in', 'in ·')} {fmt(r.tokensOut)} out
            </Text>
          </View>
        ))}
      </View>
      <Text style={[s.total, { color: theme.colors.textGhost }]}>
        {anyEstimated ? '≈' : ''}{fmt(totalIn + totalOut)} {t('room.info.totalTokens', 'tokens in this room')}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 6 },
  loading: { paddingVertical: 16, alignItems: 'center' },
  label: {
    fontSize: 11, fontWeight: '700', letterSpacing: 0.6,
    paddingTop: 12, paddingBottom: 2, paddingLeft: 4,
  },
  card: { borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 11 },
  body: { flex: 1 },
  model: { fontSize: 14 },
  meta: { fontSize: 11, marginTop: 1 },
  tokens: { fontSize: 11 },
  total: { fontSize: 11, paddingLeft: 4 },
});
