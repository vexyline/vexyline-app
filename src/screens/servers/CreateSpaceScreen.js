/**
 * CREATE A SPACE in a server (round 35 S7) — its own screen with our header
 * (spaces will grow settings of their own). A space groups rooms; tap it in
 * the entity bar to see its rooms.
 */
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { useSelector } from 'react-redux';
import { ScreenHeader } from '../../components/chrome/BarKit';
import { instantBack } from '../../features/navigation/instantBack';
import { createSpace, updateSpace } from '../../services/server/serverSync';
import AssistantChips, { toggleIn } from '../../components/servers/AssistantChips';
import SpaceLook from '../../components/servers/SpaceLook';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import useScreenInsets from '../../navigation/useScreenInsets';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { st } from './CreateServerScreen';

export default function CreateSpaceScreen({ navigation, route }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const insets = useScreenInsets();   // inside the tabs: clear of the app's bar (round 49)
  const serverId = route?.params?.serverId || null;
  const server = useSelector(s => (s.contacts?.servers || []).find(x => x.id === serverId)) || null;
  const [name, setName] = useState('');
  // Its default assistants, chosen now (round 41 E8) — added to every room made in it.
  const [defaults, setDefaults] = useState(() => new Set());
  const [look, setLook] = useState({ icon: 'hash', color: null });   // round 42 H4
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!server || !name.trim() || busy) return;
    setBusy(true);
    try {
      const sp = await createSpace(server, name.trim());
      if (sp?.id && (defaults.size || look.icon !== 'hash' || look.color)) {
        await updateSpace(server, sp.id, { ...(defaults.size ? { defaultAssistants: [...defaults] } : {}), icon: look.icon, ...(look.color ? { color: look.color } : {}) });
      }
      notify({ kind: 'ok', icon: 'folder', text: t('servers.spaces.made', 'Space {{name}} made', { name: sp?.name || name.trim() }) });
      instantBack(navigation);
    } catch (e) { notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) }); }
    finally { setBusy(false); }
  };
  return (
    <View style={[st.container, { backgroundColor: c.bgBase, paddingTop: insets.top }]}>
      <ScreenHeader theme={theme} onBack={() => instantBack(navigation)} backLabel={t('common.close', 'Close')}
        title={t('rooms.srv.newSpace', 'Create space')} subtitle={server?.name || ''} icon="folder-plus" />
      <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
        <Text style={[st.label, { color: c.textSecondary }]}>{t('room.new.name', 'Name')}</Text>
        <TextInput value={name} onChangeText={setName} placeholder={t('servers.spaces.placeholder', 'Space name, e.g. Design')} placeholderTextColor={c.textGhost}
          maxLength={40} autoFocus style={[st.input, { color: c.textPrimary, borderColor: c.border }]} returnKeyType="done" onSubmitEditing={create} />
        <Text style={{ fontSize: 12.5, lineHeight: 17, color: c.textGhost }}>{t('servers.spaces.newBody', 'A space groups rooms — tap it in the bar to see its rooms.')}</Text>
        <SpaceLook icon={look.icon} color={look.color} onChange={(p) => setLook(cur => ({ ...cur, ...p }))} c={c} t={t} />
        {(server?.assistants || []).length > 0 && (<>
          <Text style={[st.label, { color: c.textSecondary }]}>{t('servers.spaces.defaults', 'Default assistants')}</Text>
          <Text style={{ fontSize: 12.5, lineHeight: 17, color: c.textGhost }}>{t('servers.spaces.defaultsHint', 'Added to every new room in this space (with the server\'s own defaults).')}</Text>
          <AssistantChips assistants={server.assistants} picked={defaults} onToggle={(id) => setDefaults(cur => toggleIn(cur, id))} c={c} t={t} />
        </>)}
      </ScrollView>
      <View style={[st.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable onPress={create} disabled={!name.trim() || busy} style={({ pressed }) => [st.cta, { backgroundColor: c.accent, opacity: name.trim() ? 1 : 0.5 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 16 }}>{t('servers.space.create', 'Create')}</Text>}
        </Pressable>
      </View>
    </View>
  );
}
