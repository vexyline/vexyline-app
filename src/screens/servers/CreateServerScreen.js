/**
 * CREATE A SERVER (round 35 S10) — its own screen with our header: a name,
 * what it is for, a picture, and (with several hosts linked) WHICH host it
 * lives on. You become its owner; invite people from its settings.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import { ScreenHeader } from '../../components/chrome/BarKit';
import ServerAvatar, { pickSquarePhoto } from '../../components/servers/ServerAvatar';
import { instantBack } from '../../features/navigation/instantBack';
import { pickInstance } from '../../features/servers/serverActions';
import { createServer, updateServerInfo, setServerAvatar, setServerPrivate } from '../../services/server/serverSync';
import { Toggle } from '../../components/settings/SettingsPrimitives';
import { statusOf } from '../../services/server/instances';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import useScreenInsets from '../../navigation/useScreenInsets';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

const EMPTY = [];

export default function CreateServerScreen({ navigation }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const insets = useScreenInsets();
  const hosts = useSelector(st => st.instances?.list) || EMPTY;
  const [host, setHost] = useState(() => pickInstance(hosts)?.id || null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [priv, setPriv] = useState(false);   // private from the start (round 51)
  const preview = useMemo(() => ({ name: name || '#', avatarUri: photo, avatarColor: c.accent }), [name, photo, c.accent]);
  const create = async () => {
    if (!name.trim() || !host || busy) return;
    setBusy(true);
    try {
      const sv = await createServer(host, name.trim());
      if (desc.trim()) await updateServerInfo(sv, { description: desc.trim() }).catch(() => {});
      if (priv) await setServerPrivate(sv, true).catch(e => notify({ kind: 'error', icon: 'lock', text: serverText(e) }));
      if (photo) await setServerAvatar(sv, photo).catch(e => notify({ kind: 'error', icon: 'image', text: serverText(e) }));
      notify({ kind: 'ok', icon: 'check', text: t('servers.space.created', '{{name}} is ready — invite people from its menu', { name: sv.name }) });
      instantBack(navigation);
    } catch (e) {
      notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) });
    } finally { setBusy(false); }
  };
  return (
    <View style={[st.container, { backgroundColor: c.bgBase, paddingTop: insets.top }]}>
      <ScreenHeader theme={theme} onBack={() => instantBack(navigation)} backLabel={t('common.close', 'Close')}
        title={t('servers.space.createTitle', 'Create a server')} subtitle={t('servers.create.subtitle', 'Rooms, people and a shared Library')} icon="globe" />
      <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Pressable onPress={async () => { const u = await pickSquarePhoto(); if (u) setPhoto(u); }} accessibilityRole="button" accessibilityLabel={t('servers.avatar.change', 'Change the server picture')}>
            <ServerAvatar server={preview} size={88} />
            <View style={[st.cam, { backgroundColor: c.accent, borderColor: c.bgBase }]}><Feather name="camera" size={14} color={c.bgBase} /></View>
          </Pressable>
          <Text style={{ fontSize: 12.5, color: c.textGhost }}>{t('servers.create.photoHint', 'A picture (optional)')}</Text>
        </View>
        <Text style={[st.label, { color: c.textSecondary }]}>{t('room.new.name', 'Name')}</Text>
        <TextInput value={name} onChangeText={setName} placeholder={t('servers.space.namePlaceholder', 'Name, e.g. Studio')} placeholderTextColor={c.textGhost}
          maxLength={60} autoFocus style={[st.input, { color: c.textPrimary, borderColor: c.border }]} returnKeyType="next" />
        <Text style={[st.label, { color: c.textSecondary }]}>{t('servers.create.desc', 'What it is for')}</Text>
        <TextInput value={desc} onChangeText={setDesc} placeholder={t('servers.info.descPlaceholder', 'What this server is for (members see it here)')} placeholderTextColor={c.textGhost}
          maxLength={400} multiline style={[st.input, st.multi, { color: c.textPrimary, borderColor: c.border }]} />
        <Text style={[st.label, { color: c.textSecondary }]}>{t('servers.create.host', 'Lives on')}</Text>
        <View style={st.chips}>
          {hosts.map(h => {
            const on = host === h.id;
            return (
              <Pressable key={h.id} onPress={() => setHost(h.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent' }]}>
                <Feather name={h.mode === 'hosted' ? 'cloud' : 'hard-drive'} size={13} color={on ? c.accent : c.textSecondary} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: on ? c.accent : c.textSecondary }} numberOfLines={1}>
                  {h.name}{statusOf(h.id).status === 'online' ? '' : ` · ${t('servers.status.offline', 'offline')}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {/* Private (round 51): not listed in search; found only by its exact #handle, joined by request. */}
        <Pressable onPress={() => setPriv(v => !v)} style={[st.privRow, { borderColor: c.border }]} accessibilityRole="switch" accessibilityState={{ checked: priv }}>
          <Feather name="lock" size={16} color={priv ? c.accent : c.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: c.textPrimary }}>{t('servers.create.private', 'Private server')}</Text>
            <Text style={{ fontSize: 12.5, color: c.textGhost }}>{t('servers.create.privateHint', 'Not listed in search; people who know its #handle ask to join')}</Text>
          </View>
          <Toggle value={priv} onValueChange={setPriv} />
        </Pressable>
        <Text style={{ fontSize: 12.5, lineHeight: 17, color: c.textGhost }}>{t('servers.create.note', 'You will be its owner. Everything in it — rooms, files, its Library — is kept on that host.')}</Text>
      </ScrollView>
      <View style={[st.footer, { paddingBottom: Math.max(insets.bottom, 20) }]}>
        <Pressable onPress={create} disabled={!name.trim() || !host || busy} style={({ pressed }) => [st.cta, { backgroundColor: c.accent, opacity: name.trim() && host ? 1 : 0.5 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800', fontSize: 16 }}>{t('servers.space.create', 'Create')}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

export const st = StyleSheet.create({
  container: { flex: 1 },
  // Close under the header (round 48: too much empty space above the first field).
  body: { paddingHorizontal: 20, paddingTop: 0, paddingBottom: 16, gap: 10 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 8 },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 16 },
  multi: { minHeight: 84, paddingTop: 12, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1 },
  cam: { position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
  privRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginTop: 6 },
  cta: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
