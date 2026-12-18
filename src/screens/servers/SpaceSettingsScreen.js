/**
 * A SPACE's settings (round 36 S4/S5) — from a picked space's ⋮ → Edit space:
 * its name and description, its #tag (how messages refer to it), its DEFAULT
 * assistants (added to every room made in it), and deleting it (its rooms
 * stay, outside any space).
 */
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { ScreenHeader, PillButton } from '../../components/chrome/BarKit';
import AssistantChips, { toggleIn } from '../../components/servers/AssistantChips';
import SpaceLook from '../../components/servers/SpaceLook';
import { instantBack } from '../../features/navigation/instantBack';
import { tagOf } from '../../features/people/mentions';
import { can, updateSpace } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import useScreenInsets from '../../navigation/useScreenInsets';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { st as form } from './CreateServerScreen';
import { askDeleteSpace } from '../../features/servers/serverActions';

export default function SpaceSettingsScreen({ navigation, route }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const insets = useScreenInsets();   // inside the tabs: clear of the app's bar (round 49)
  const { serverId, spaceId } = route?.params || {};
  const server = useSelector(s => (s.contacts?.servers || []).find(x => x.id === serverId)) || null;
  const space = (server?.spaces || []).find(x => x.id === spaceId) || null;
  const editable = can(server, 'MANAGE_ROOMS');
  const [name, setName] = useState(space?.name || '');
  const [desc, setDesc] = useState(space?.description || '');
  const [defaults, setDefaults] = useState(() => new Set(space?.defaultAssistants || []));
  const [look, setLook] = useState({ icon: space?.icon || 'hash', color: space?.color || null });   // round 42 H4
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (space) { setName(space.name); setDesc(space.description || ''); setDefaults(new Set(space.defaultAssistants || [])); } }, [space?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!server || !space) {
    return (
      <View style={[form.container, { backgroundColor: c.bgBase, paddingTop: insets.top }]}>
        <ScreenHeader theme={theme} onBack={() => instantBack(navigation)} title={t('rooms.space.edit', 'Edit space')} icon="hash" />
        <Text style={{ padding: 20, color: c.textGhost }}>{t('servers.spaces.gone', 'This space is not there any more.')}</Text>
      </View>
    );
  }
  const save = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await updateSpace(server, space.id, { name: name.trim(), description: desc.trim(), defaultAssistants: [...defaults], icon: look.icon, color: look.color || '' });
      notify({ kind: 'ok', icon: 'check', text: t('servers.info.saved', 'Saved') });
      instantBack(navigation);
    } catch (e) { notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) }); } finally { setBusy(false); }
  };
  const remove = () => askDeleteSpace({ server, space, t, onDone: () => instantBack(navigation) });
  const tag = tagOf(name || space.name);
  return (
    <View style={[form.container, { backgroundColor: c.bgBase, paddingTop: insets.top }]}>
      <ScreenHeader theme={theme} onBack={() => instantBack(navigation)} backLabel={t('common.close', 'Close')}
        title={t('rooms.space.edit', 'Edit space')} subtitle={server.name} icon="hash"
        // Save in the header, as in Settings (round 41 E8: a footer button left a band of empty space).
        right={editable ? <PillButton theme={theme} icon={busy ? 'loader' : 'check'} tint={c.accent} label={t('common.save', 'Save')} onPress={save} disabled={busy || !name.trim()} /> : null} />
      <ScrollView contentContainerStyle={[form.body, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <Text style={[form.label, { color: c.textSecondary }]}>{t('room.new.name', 'Name')}</Text>
        <TextInput value={name} onChangeText={setName} editable={editable} maxLength={40} style={[form.input, { color: c.textPrimary, borderColor: c.border }]} />
        <Pressable onPress={() => { Clipboard.setStringAsync(`#${tag}`).catch(() => {}); notify({ kind: 'ok', icon: 'copy', text: t('common.copied', 'Copied') }); }} style={st.tag} accessibilityRole="button">
          <Feather name="hash" size={13} color={c.accent} />
          <Text style={{ color: c.accent, fontWeight: '700' }}>{tag}</Text>
          <Text style={{ color: c.textGhost, fontSize: 12.5 }}>{t('servers.spaces.tagHint', 'how messages refer to it — tap to copy')}</Text>
        </Pressable>
        <Text style={[form.label, { color: c.textSecondary }]}>{t('servers.spaces.desc', 'What it is for')}</Text>
        <TextInput value={desc} onChangeText={setDesc} editable={editable} multiline maxLength={400} placeholder={t('servers.spaces.descPlaceholder', 'Shown in its header and info')} placeholderTextColor={c.textGhost}
          style={[form.input, form.multi, { color: c.textPrimary, borderColor: c.border }]} />
        <SpaceLook icon={look.icon} color={look.color} disabled={!editable} onChange={(p) => setLook(cur => ({ ...cur, ...p }))} c={c} t={t} />
        <Text style={[form.label, { color: c.textSecondary }]}>{t('servers.spaces.defaults', 'Default assistants')}</Text>
        <Text style={{ fontSize: 12.5, lineHeight: 17, color: c.textGhost }}>{t('servers.spaces.defaultsHint', 'Added to every new room in this space (with the server\'s own defaults).')}</Text>
        <AssistantChips assistants={server.assistants || []} picked={defaults} disabled={!editable} onToggle={(id) => setDefaults(cur => toggleIn(cur, id))} c={c} t={t} />
        {editable && (
          <Pressable onPress={remove} style={[st.danger, { borderColor: c.danger }]} accessibilityRole="button">
            <Feather name="trash-2" size={15} color={c.danger} />
            <Text style={{ color: c.danger, fontWeight: '700' }}>{t('servers.spaces.delete', 'Delete this space')}</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  danger: { flexDirection: 'row', gap: 8, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
});
