/**
 * Room info → "Gathered here": what models read and found in this room
 * (db/material.js) — findings, pages, articles, searches — kept after a
 * stopped reply and offered to the next model. Clear removes it all.
 */
import { t as tx } from '../../../i18n';
import React, { memo, useEffect, useState, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { listMaterial, clearMaterial } from '../../../db/material';
import { hostMaterial, clearHostMaterial } from '../../../services/server/roomSync';

const ICON = { finding: 'star', page: 'globe', wiki: 'book-open', search: 'search', entry: 'file-text' };
const ago = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${Math.max(1, m)}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};

function GatheredSection({ roomId, theme, visible }) {
  const c = theme.colors;
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!visible || !roomId) return;
    let alive = true;
    // This phone's own, and what the host's replies gathered in a synced room (round 59).
    Promise.all([
      listMaterial(roomId, { limit: 20 }).catch(() => []),
      hostMaterial(roomId).then(list => list.map(m => ({ ...m, id: `h:${m.id}`, host: true }))),
    ]).then(([mine, host]) => {
      if (!alive) return;
      const all = [...mine, ...host].sort((a, b) => (b.kind === 'finding') - (a.kind === 'finding') || String(b.lastUsedAt).localeCompare(String(a.lastUsedAt)));
      setItems(all.slice(0, 30));
    });
    return () => { alive = false; };
  }, [visible, roomId]);
  const clear = useCallback(() => {
    Promise.all([clearMaterial(roomId).catch(() => {}), clearHostMaterial(roomId)]).then(() => setItems([]));
  }, [roomId]);
  if (!items?.length) return null;
  return (
    <View style={{ gap: 6 }}>
      <View style={st.head}>
        <Text style={[st.title, { color: c.textGhost }]}>{tx('room.ui.gatheredSection.gatheredHereLength', 'Gathered here · {{length}}', { length: items.length })}</Text>
        <Pressable onPress={clear} hitSlop={8}><Text style={{ color: c.danger, fontSize: 12.5, fontWeight: '600' }}>{tx('room.ui.gatheredSection.clear', 'Clear')}</Text></Pressable>
      </View>
      <View style={[st.card, { backgroundColor: c.bgElevated }]}>
        {items.map((m, i) => (
          <View key={m.id} style={[st.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
            <Feather name={ICON[m.kind] || 'file'} size={14} color={m.kind === 'finding' ? c.accent : c.textSecondary} />
            <Text style={{ flex: 1, fontSize: 13, color: c.textPrimary }} numberOfLines={2}>{m.kind === 'finding' ? m.gist : m.title}</Text>
            <Text style={{ fontSize: 11.5, color: c.textGhost }}>{`${m.pinned ? '📌 ' : ''}${ago(m.lastUsedAt)}`}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 11.5, color: c.textGhost, paddingHorizontal: 4 }}>
        {tx('room.ui.gatheredSection.keptForTheNextReply', 'Kept for the next reply in this room, whichever assistant answers. Findings last 30 days, pages a week, searches a day; what gets used lasts longer.')}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4 },
  title: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  card: { borderRadius: 12, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9 },
});

export default memo(GatheredSection);
