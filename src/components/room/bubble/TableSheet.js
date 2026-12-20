/**
 * A markdown table on its own, in a sheet: nothing around it handles taps
 * or long-presses, so it scrolls sideways freely (inside a message bubble it
 * competes with the bubble's gestures). Cells are selectable.
 */
import { t as tx } from '../../../i18n';
import React, { memo } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../../ui/BottomSheet';

function TableSheet({ table, theme, onClose }) {
  const c = theme.colors;
  const cols = Math.max(table.head.length, ...table.rows.map(r => r.length));
  const width = cols > 4 ? 150 : 180;
  const header = (
    <View style={st.head}>
      <Text style={[st.title, { color: c.textPrimary }]}>{tx('room.ui.tableSheet.tableLengthRowsColsColumns', 'Table · {{length}} rows × {{cols}} columns', { length: table.rows.length, cols })}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10}><Feather name="x" size={19} color={c.textSecondary} /></Pressable>
    </View>
  );
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.7} expandable header={header}>
      <ScrollView>
        <ScrollView horizontal contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}>
          <View>
            <View style={[st.row, { borderBottomColor: c.borderStrong || c.border, borderBottomWidth: 1 }]}>
              {Array.from({ length: cols }).map((_, i) => (
                <Text key={i} selectable style={[st.cell, st.th, { width, color: c.textPrimary, textAlign: table.align[i] || 'left' }]}>
                  {table.head[i] || ''}
                </Text>
              ))}
            </View>
            {table.rows.map((r, ri) => (
              <View key={ri} style={[st.row, { borderBottomColor: c.border }]}>
                {Array.from({ length: cols }).map((_, i) => (
                  <Text key={i} selectable style={[st.cell, { width, color: c.textSecondary, textAlign: table.align[i] || 'left' }]}>
                    {r[i] || ''}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </ScrollView>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8, justifyContent: 'space-between' },
  title: { fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  cell: { fontSize: 14, paddingRight: 14, lineHeight: 19 },
  th: { fontWeight: '700' },
});

export default memo(TableSheet);
