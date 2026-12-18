/**
 * Folder sheets: name a folder (new / rename), pick a folder to move entries
 * into, and a folder's actions (rename, who can see it, delete).
 */
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import { childrenOf, pathOf, subtreeIds } from '../../features/notebook/folderTree';

export function FolderNameSheet({ visible, initial = '', title, onClose, onSave, theme, tr }) {
  const c = theme.colors;
  const [name, setName] = useState(initial);
  useEffect(() => { if (visible) setName(initial); }, [visible, initial]);
  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.4} expandable={false} eager avoidKeyboard>
      <View style={st.pad}>
        <Text style={[st.title, { color: c.textPrimary }]}>{title}</Text>
        <TextInput value={name} onChangeText={setName} autoFocus placeholder={tr('notebook.folders.name', 'Folder name')}
          placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]}
          onSubmitEditing={() => name.trim() && onSave(name.trim())} returnKeyType="done" />
        <Pressable disabled={!name.trim()} onPress={() => onSave(name.trim())}
          style={({ pressed }) => [st.btn, { backgroundColor: c.accent, opacity: name.trim() ? 1 : 0.4 }, pressed && { opacity: 0.85 }]}>
          <Text style={{ color: c.bgBase, fontWeight: '800' }}>{tr('common.save', 'Save')}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

/**
 * The folder browser itself (round 43 L1) — the crumbs, "… here", a new
 * folder made where you are (typed right here), the folders inside — for a
 * sheet that shows it IN PLACE (Save to my Library). The Move sheet's look.
 */
export function FolderBrowser({ folders, title, hereLabel, hereIcon = 'corner-down-right', onPick, onCreate = null, theme, tr }) {
  const c = theme.colors;
  const [at, setAt] = useState(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const path = pathOf(folders, at);
  const kids = childrenOf(folders, at);
  const make = () => {
    const n = name.trim();
    if (!n || !onCreate) return;
    const id = onCreate(n, at || null);
    setNaming(false); setName('');
    if (id) setAt(id);
  };
  return (
    <View>
      <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 6 }}>
        {!!title && <Text style={[st.title, { color: c.textPrimary }]}>{title}</Text>}
        <View style={st.crumbs}>
          <Pressable onPress={() => setAt(null)} hitSlop={6} style={st.crumb}>
            <Feather name="book" size={13} color={at ? c.textSecondary : c.accent} />
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: at ? c.textSecondary : c.accent }}>{tr('notebook.folders.top', 'Library')}</Text>
          </Pressable>
          {path.map((f, i) => (
            <Pressable key={f.id} onPress={() => setAt(f.id)} hitSlop={6} style={st.crumb}>
              <Feather name="chevron-right" size={13} color={c.textGhost} />
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: i === path.length - 1 ? c.accent : c.textSecondary }} numberOfLines={1}>{f.name}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <Pressable onPress={() => onPick(at || null)} style={({ pressed }) => [st.here, { backgroundColor: c.accent }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Feather name={hereIcon} size={16} color={c.bgBase} />
          <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 14.5 }} numberOfLines={1}>{hereLabel}</Text>
        </Pressable>
        {!!onCreate && (
          <Pressable onPress={() => setNaming(v => !v)} style={({ pressed }) => [st.newBtn, { borderColor: naming ? c.accent : c.border }, pressed && { opacity: 0.7 }]} accessibilityRole="button"
            accessibilityLabel={tr('notebook.folders.newHere', 'New folder here')}>
            <Feather name="folder-plus" size={17} color={c.accent} />
          </Pressable>
        )}
      </View>
      {naming && (
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 8 }}>
          <TextInput value={name} onChangeText={setName} autoFocus placeholder={tr('notebook.folders.name', 'Folder name')} placeholderTextColor={c.textGhost}
            onSubmitEditing={make} returnKeyType="done" style={[st.input, { flex: 1, color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
          <Pressable onPress={make} disabled={!name.trim()} style={[st.newBtn, { backgroundColor: c.accent, borderColor: c.accent, opacity: name.trim() ? 1 : 0.4 }]} accessibilityRole="button"
            accessibilityLabel={tr('notebook.folders.create', 'Create the folder')}>
            <Feather name="check" size={17} color={c.bgBase} />
          </Pressable>
        </View>
      )}
      {!!at && (
        <Pressable onPress={() => setAt(path[path.length - 2]?.id || null)} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]}>
          <Feather name="corner-left-up" size={17} color={c.textSecondary} />
          <Text style={{ flex: 1, fontSize: 15, color: c.textSecondary }}>{tr('notebook.folders.up', 'Up one folder')}</Text>
        </Pressable>
      )}
      {kids.map(f => (
        <Pressable key={f.id} onPress={() => setAt(f.id)} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]}>
          <Feather name="folder" size={17} color={c.textSecondary} />
          <Text style={{ flex: 1, fontSize: 15, color: c.textPrimary }} numberOfLines={1}>{f.name}</Text>
          {childrenOf(folders, f.id).length > 0 && <Text style={{ fontSize: 12, color: c.textGhost }}>{childrenOf(folders, f.id).length}</Text>}
          <Feather name="chevron-right" size={16} color={c.textGhost} />
        </Pressable>
      ))}
      {!kids.length && <Text style={{ paddingHorizontal: 20, paddingVertical: 12, fontSize: 13, color: c.textGhost }}>{tr('notebook.folders.noSub', 'No folders inside.')}</Text>}
    </View>
  );
}

/**
 * Choose where entries go by BROWSING the folder tree: tap a folder to go
 * in, ‹ to go up; "Move here" (or "Import here") puts them in the folder
 * you are in. A new folder is made where you are.
 * mode: 'move' | 'import' | 'folder' (moving a folder: it and its subfolders
 * are not offered as places).
 */
export function FolderPickerSheet({ visible, folders, count = 1, onClose, onPick, onNew, theme, tr, mode = 'move', start = null, moving = null }) {
  const c = theme.colors;
  const [at, setAt] = useState(start);
  useEffect(() => { if (visible) setAt(start || null); }, [visible, start]);
  const blocked = moving ? subtreeIds(folders, moving) : new Set();
  const path = pathOf(folders, at);
  const kids = childrenOf(folders, at).filter(f => !blocked.has(f.id));
  const title = mode === 'import' ? tr('notebook.folders.importTo', 'Import to')
    : count > 1 ? tr('notebook.folders.moveN', 'Move {{n}} entries to', { n: count }) : tr('notebook.folders.moveTitle', 'Move to');
  const hereLabel = mode === 'import' ? tr('notebook.folders.importHere', 'Import here') : tr('notebook.folders.moveHere', 'Move here');
  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.6} eager
      header={(
        <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 6 }}>
          <Text style={[st.title, { color: c.textPrimary }]}>{title}</Text>
          <View style={st.crumbs}>
            <Pressable onPress={() => setAt(null)} hitSlop={6} style={st.crumb}>
              <Feather name="book" size={13} color={at ? c.textSecondary : c.accent} />
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: at ? c.textSecondary : c.accent }}>{tr('notebook.folders.top', 'Library')}</Text>
            </Pressable>
            {path.map((f, i) => (
              <Pressable key={f.id} onPress={() => setAt(f.id)} hitSlop={6} style={st.crumb}>
                <Feather name="chevron-right" size={13} color={c.textGhost} />
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: i === path.length - 1 ? c.accent : c.textSecondary }} numberOfLines={1}>{f.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingBottom: 8 }}>
        <Pressable onPress={() => onPick(at || null)} style={({ pressed }) => [st.here, { backgroundColor: c.accent }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Feather name={mode === 'import' ? 'download' : 'corner-down-right'} size={16} color={c.bgBase} />
          <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 14.5 }} numberOfLines={1}>{hereLabel}</Text>
        </Pressable>
        {!!onNew && (
          <Pressable onPress={() => onNew(at || null)} style={({ pressed }) => [st.newBtn, { borderColor: c.border }, pressed && { opacity: 0.7 }]} accessibilityRole="button"
            accessibilityLabel={tr('notebook.folders.newHere', 'New folder here')}>
            <Feather name="folder-plus" size={17} color={c.accent} />
          </Pressable>
        )}
      </View>
      {!!at && (
        <Pressable onPress={() => setAt(path[path.length - 2]?.id || null)} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]}>
          <Feather name="corner-left-up" size={17} color={c.textSecondary} />
          <Text style={{ flex: 1, fontSize: 15, color: c.textSecondary }}>{tr('notebook.folders.up', 'Up one folder')}</Text>
        </Pressable>
      )}
      {kids.map(f => (
        <Pressable key={f.id} onPress={() => setAt(f.id)} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]}>
          <Feather name="folder" size={17} color={c.textSecondary} />
          <Text style={{ flex: 1, fontSize: 15, color: c.textPrimary }} numberOfLines={1}>{f.name}</Text>
          {childrenOf(folders, f.id).length > 0 && <Text style={{ fontSize: 12, color: c.textGhost }}>{childrenOf(folders, f.id).length}</Text>}
          <Feather name="chevron-right" size={16} color={c.textGhost} />
        </Pressable>
      ))}
      {!kids.length && <Text style={{ paddingHorizontal: 20, paddingVertical: 12, fontSize: 13, color: c.textGhost }}>{tr('notebook.folders.noSub', 'No folders inside.')}</Text>}
    </BottomSheet>
  );
}

export function FolderActionsSheet({ visible, folder, onClose, onRename, onAccess, onDelete, onMove, onNewInside, theme, tr }) {
  const c = theme.colors;
  const Row = ({ icon, label, onPress, danger }) => (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]}>
      <Feather name={icon} size={17} color={danger ? c.danger : c.textSecondary} />
      <Text style={{ flex: 1, fontSize: 15, color: danger ? c.danger : c.textPrimary }}>{label}</Text>
    </Pressable>
  );
  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.5} expandable={false} eager
      header={<Text style={[st.title, { color: c.textPrimary, paddingHorizontal: 20, paddingBottom: 8 }]} numberOfLines={1}>{folder?.name || ''}</Text>}>
      <Row icon="edit-2" label={tr('notebook.folders.rename', 'Rename')} onPress={onRename} />
      {!!onNewInside && <Row icon="folder-plus" label={tr('notebook.folders.newInside', 'New folder inside')} onPress={onNewInside} />}
      {!!onMove && <Row icon="corner-down-right" label={tr('notebook.folders.moveFolder', 'Move')} onPress={onMove} />}
      <Row icon="lock" label={tr('notebook.folders.access', 'Who can see this folder')} onPress={onAccess} />
      <Row icon="trash-2" label={tr('notebook.folders.delete', 'Delete folder (entries stay)')} onPress={onDelete} danger />
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  title: { fontSize: 17, fontWeight: '800' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 44, fontSize: 15 },
  btn: { height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14 },
  crumbs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  crumb: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 160 },
  here: { flex: 1, height: 44, borderRadius: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  newBtn: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
