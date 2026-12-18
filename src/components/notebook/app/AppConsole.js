/**
 * The app's console (Settings → Developer → Console): its errors and logs,
 * newest last, over the bottom of the app. Errors also show a red dot on the
 * collapsed bar. Tap the bar to open / close; Clear empties it.
 */
import React, { memo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

function AppConsole({ logs, onClear, c, tr, bottom = 0 }) {
  const [open, setOpen] = useState(false);
  const errors = logs.filter(l => l.level === 'error').length;
  return (
    <View style={[st.wrap, { bottom, backgroundColor: c.bgElevated, borderColor: c.border }]}>
      <Pressable onPress={() => setOpen(v => !v)} style={st.bar} accessibilityRole="button">
        <Feather name="terminal" size={14} color={c.textSecondary} />
        <Text style={{ flex: 1, fontSize: 12.5, color: c.textSecondary }}>{tr('notebook.app.console', 'Console · {{n}} lines', { n: logs.length })}</Text>
        {errors > 0 && <View style={[st.badge, { backgroundColor: c.danger }]}><Text style={st.badgeTxt}>{errors}</Text></View>}
        <Pressable hitSlop={8} onPress={onClear}><Text style={{ fontSize: 12, fontWeight: '700', color: c.accent }}>{tr('notebook.app.consoleClear', 'Clear')}</Text></Pressable>
        <Feather name={open ? 'chevron-down' : 'chevron-up'} size={15} color={c.textGhost} />
      </Pressable>
      {open && (
        <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 8 }}>
          {logs.map((l, i) => (
            <Text key={i} selectable style={[st.line, { color: l.level === 'error' ? c.danger : l.level === 'warn' ? (c.warning || '#E0A100') : c.textPrimary }]}>
              {l.at ? `${l.at}  ` : ''}{l.text}
            </Text>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

export default memo(AppConsole);

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 8, right: 8, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 36 },
  badge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  badgeTxt: { color: '#fff', fontSize: 11, fontWeight: '800' },
  line: { fontSize: 11.5, fontFamily: 'monospace', paddingVertical: 2 },
});
