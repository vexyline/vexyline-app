/**
 * Files linked on a message (an assistant made them in a workspace —
 * services/files): one row each — icon, name, size. Tap → the file
 * inspector (its content, a .zip's list, a .docx's text) with Download and
 * Share. The sheet is mounted only while open.
 */
import React, { memo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../../theme';
import { t as tx } from '../../../i18n';
import { fileIcon } from '../../../services/files/makeFiles';
import { FileSheet } from '../../notebook/WorkspaceFiles';
import { workspaceDir } from '../../../services/workspace/storage';
import { downloadUriFile } from '../../../services/media/save';
import { notify } from '../../../ui/notifyStore';

/** Its name, and where it sits in its workspace ("" at the top). Pure — tested. */
export const fileName = (f) => String(f?.name || f?.title || String(f?.path || '').split('/').pop() || 'file');
export const fileFolder = (f) => { const p = String(f?.path || ''); return p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''; };

/** The workspace is on this device (a file from another device of a synced room may not be). */
const hereWs = (f) => { try { return !!f?.workspaceId && !!f?.path && workspaceDir(f.workspaceId).exists; } catch { return false; } };

const fmtSize = (n) => (!n ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

function FileLinks({ files, onLongPress, color }) {
  const theme = useTheme();
  const c = theme.colors;
  const [open, setOpen] = useState(null);
  if (!files?.length) return null;
  const tint = color || c.accent;
  return (
    <View style={st.wrap}>
      {files.map((f, i) => (
        <Pressable key={`${f.workspaceId || f.blob?.hash || i}:${f.path || fileName(f)}`} onLongPress={onLongPress} delayLongPress={320}
          onPress={async () => {
            if (hereWs(f)) { setOpen(f); return; }
            // From another device (round 82): its download, saved where you choose.
            if (f.uri) { const r = await downloadUriFile(f.uri, fileName(f)); if (r?.ok === false && r.reason === 'missing') notify({ kind: 'error', icon: 'file', text: tx('room.ui.fileLinks.missing', 'This file is not on this device yet') }); return; }
            notify({ kind: 'info', icon: 'download', text: tx('room.ui.fileLinks.coming', 'The file is still on its way') });
          }}
          accessibilityRole="button" accessibilityLabel={tx('room.ui.fileLinks.open', 'Open file {{name}}', { name: fileName(f) })}
          style={({ pressed }) => [st.row, { borderColor: `${tint}40`, backgroundColor: pressed ? `${tint}1A` : `${tint}0D` }]}>
          <View style={[st.icon, { backgroundColor: `${tint}22` }]}>
            <Feather name={fileIcon(fileName(f))} size={16} color={tint} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[st.name, { color: c.textPrimary }]} numberOfLines={1}>{fileName(f)}</Text>
            <Text style={[st.meta, { color: c.textGhost }]} numberOfLines={1}>
              {[fmtSize(f.size || f.blob?.size), fileFolder(f)].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Feather name="download" size={15} color={c.textGhost} />
        </Pressable>
      ))}
      {!!open && (
        <FileSheet file={{ path: open.path, size: open.size || 0 }} workspaceId={open.workspaceId} onClose={() => setOpen(null)} theme={theme} />
      )}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 6, marginBottom: 6, width: 260, maxWidth: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  icon: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12, marginTop: 1 },
});

export default memo(FileLinks);
