/**
 * A SERVER ASSISTANT'S PERMISSIONS THERE (round 42 A4/A5) — in the assistant
 * editor opened from a server (its Permissions tab), and for someone else's
 * assistant (the server's page for it): which of the server's Library
 * folders it reads, default in new rooms, and taking it out of the server.
 * Saved at once.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import { SectionHeader, Card, Row, Toggle } from '../settings/SettingsPrimitives';
import FolderPicker from '../settings/FolderPicker';
import ConfirmDialogService from '../ui/ConfirmDialogService';
import { can, setAssistantFolders, removeServerAssistant, updateServerIdentity } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';

const EMPTY = [];

export default function ServerAssistantAccess({ server, assistantId, c, t, onRemoved = null }) {
  const me = useSelector(st => (st.instances?.list || []).find(x => x.id === server?.instanceId)?.accountId) || null;
  const folders = useSelector(st => st.notebook?.folders) || EMPTY;
  const serverFolders = useMemo(() => folders.filter(f => f.serverId === server?.id), [folders, server?.id]);
  const a = (server?.assistants || []).find(x => x.id === assistantId) || null;
  const [value, setValue] = useState(() => (Array.isArray(a?.folders) ? a.folders : null));
  if (!server || !a) return null;
  const mayEdit = a.ownerId === me || can(server, 'MANAGE_ASSISTANTS');
  const fail = (e) => notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) });
  const change = (v) => { setValue(v); setAssistantFolders(server, a.id, v).catch(fail); };
  const isDefault = (server.defaultAssistants || []).includes(a.id);
  const toggleDefault = (on) => {
    const next = new Set(server.defaultAssistants || []);
    if (on) next.add(a.id); else next.delete(a.id);
    updateServerIdentity(server, { defaultAssistants: [...next] }).catch(fail);
  };
  const remove = () => ConfirmDialogService.show({
    title: t('servers.assistants.removeTitle', 'Take {{name}} out of {{server}}?', { name: a.name, server: server.name }),
    message: t('servers.assistants.removeBody', 'It leaves the server\'s list; rooms that had it keep their messages.'),
    confirmLabel: t('servers.space.kick', 'Remove'), destructive: true,
    onConfirm: async () => { try { await removeServerAssistant(server, a.id); onRemoved?.(); } catch (e) { fail(e); } },
  });
  return (
    <View>
      <SectionHeader title={t('servers.assistants.libraryIn', 'In {{server}}\'s Library', { server: server.name })} hint={t('servers.assistants.libraryHint', 'What it reads when it answers in this server\'s rooms — never your own Library')} />
      <Card>
        <View style={{ paddingHorizontal: 12, paddingVertical: 4 }}>
          <FolderPicker folders={serverFolders} value={value} onChange={change} disabled={!mayEdit} c={c} t={t}
            allLabel={t('servers.assistants.allLibraryLong', 'The server\'s whole Library')} someLabel={t('servers.assistants.onlyFolders', 'Only these folders')}
            emptyText={t('servers.assistants.noFolders', 'The server\'s Library has no folders yet (make them in its Library).')} />
        </View>
      </Card>
      <Card>
        <Row icon="star" label={t('servers.assistants.defaultRow', 'Default in new rooms')} right={<Toggle value={isDefault} disabled={!can(server, 'MANAGE_SERVER')} onValueChange={toggleDefault} />} />
      </Card>
      {mayEdit && (
        <Pressable onPress={remove} style={[st.danger, { borderColor: c.danger }]} accessibilityRole="button">
          <Feather name="user-x" size={15} color={c.danger} />
          <Text style={{ color: c.danger, fontWeight: '700' }}>{t('servers.assistants.remove', 'Take it out of the server')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  danger: { flexDirection: 'row', gap: 8, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginHorizontal: 16, marginTop: 14 },
});
