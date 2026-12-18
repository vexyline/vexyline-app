/**
 * WHICH LIBRARY FOLDERS (round 42 A5) — one control for an assistant's
 * folders, in your Library or a server's: two choices, then the folder tree
 * (indented; a folder includes the ones inside it).
 *
 *   <FolderPicker folders value onChange allLabel someLabel disabled c t />
 *   value: null (the first choice) | [folderId…]
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

export default function FolderPicker({ folders = [], value, onChange, allLabel, someLabel, emptyText = null, disabled = false, c, t }) {
  const some = Array.isArray(value);
  const chosen = new Set(value || []);
  const depth = (f) => { let n = 0; for (let p = f.parentId; p && n < 8; n++) p = folders.find(x => x.id === p)?.parentId; return n; };
  // Parents before children, in tree order.
  const ordered = [];
  const walk = (parent) => folders.filter(f => (f.parentId || null) === parent).sort((a, b) => String(a.name).localeCompare(String(b.name))).forEach((f) => { ordered.push(f); walk(f.id); });
  walk(null);
  for (const f of folders) if (!ordered.includes(f)) ordered.push(f);   // orphans last
  return (
    <View style={{ gap: 2 }}>
      {[{ v: false, label: allLabel }, { v: true, label: someLabel }].map(o => (
        <Pressable key={String(o.v)} disabled={disabled} onPress={() => onChange(o.v ? [...chosen] : null)} style={st.opt}
          accessibilityRole="radio" accessibilityState={{ selected: some === o.v }}>
          <Feather name={some === o.v ? 'check-circle' : 'circle'} size={18} color={some === o.v ? c.accent : c.textGhost} />
          <Text style={{ flex: 1, fontSize: 15, color: c.textPrimary }}>{o.label}</Text>
        </Pressable>
      ))}
      {some && (
        <View style={[st.card, { borderColor: c.border }]}>
          {!ordered.length && <Text style={{ color: c.textGhost, padding: 10 }}>{emptyText || t('folders.none', 'No folders yet (make them in the Library).')}</Text>}
          {ordered.map(f => {
            const on = chosen.has(f.id);
            return (
              <Pressable key={f.id} disabled={disabled} onPress={() => { const n = new Set(chosen); if (on) n.delete(f.id); else n.add(f.id); onChange([...n]); }}
                style={[st.folder, { paddingLeft: 10 + depth(f) * 18 }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Feather name={on ? 'check-square' : 'square'} size={17} color={on ? c.accent : c.textGhost} />
                <Feather name="folder" size={15} color={c.textSecondary} />
                <Text style={{ flex: 1, fontSize: 14.5, color: c.textPrimary }} numberOfLines={1}>{f.name}</Text>
              </Pressable>
            );
          })}
          {!!ordered.length && <Text style={{ fontSize: 12, color: c.textGhost, padding: 8 }}>{t('servers.assistants.subfolders', 'A folder includes the folders inside it.')}</Text>}
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  opt: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingVertical: 4, marginTop: 4 },
  folder: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingRight: 10 },
});
