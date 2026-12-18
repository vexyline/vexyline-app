/**
 * Passwords & secrets — what protects the app, and tokens for other services.
 *   Password: the app's PIN code.
 *   Secrets: environment-style tokens for services without a built-in
 *   provider (services/secrets/envSecrets.js), kept in the keychain.
 * Provider keys are not here: they belong to their provider (Intelligence).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, Toggle } from '../../components/settings/SettingsPrimitives';
import BottomSheet from '../../components/ui/BottomSheet';
import Skeleton from '../../components/ui/Skeleton';
import { useAppLock } from '../../components/security/useAppLock';
import { listSecretNames, saveSecret, deleteSecret, readSecret, masked, SECRET_NAME, allowedSecretNames, setSecretAllowed } from '../../services/secrets/envSecrets';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

export default function KeysScreen({ navigation }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const lockOn = useAppLock().enabled;
  const [secrets, setSecrets] = useState(null);   // [{ name, hint }]
  const [editing, setEditing] = useState(null);   // { name, value, isNew }
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    const names = await listSecretNames();
    const allowed = new Set(await allowedSecretNames());
    setSecrets(await Promise.all(names.map(async n => ({ name: n, hint: masked(await readSecret(n).catch(() => '')), allowed: allowed.has(n) }))));
  }, []);
  useEffect(() => { load().catch(() => setSecrets([])); }, [load]);

  const canSave = !!editing && (!!editing.value || !editing.isNew) && SECRET_NAME.test(String(editing.name || '').trim());
  const save = async () => {
    if (!canSave) return;
    try {
      const name = editing.name.trim();
      if (editing.value) await saveSecret(name, editing.value);
      await setSecretAllowed(name, !!editing.allowed);
      setEditing(null); setError(null); load();
    }
    catch (e) { setError(String(e?.message || e)); }
  };
  const remove = async () => { if (editing?.name) await deleteSecret(editing.name); setEditing(null); load(); };

  return (
    <SettingsPage title={t('settings.nav.passwordsSecrets', 'Passwords & secrets')} subtitle={t('settings.keys.subtitle', 'The app\'s password, and tokens for other services')} icon="key">
      <SectionHeader title={t('settings.keys.password', 'Password')} />
      <Card>
        <Row icon="lock" label={t('privacy.pin', 'PIN code')} value={lockOn ? t('common.on', 'On') : t('common.off', 'Off')}
          onPress={() => navigation.navigate('SettingsAppLock')} />
      </Card>

      <SectionHeader title={t('settings.keys.secrets', 'Secrets')} hint={t('settings.keys.secretsHint', 'Tokens for services like Civitai or RunPod, named like environment variables')} />
      <Card>
        {secrets === null ? <View style={{ padding: 12 }}><Skeleton.Rows rows={2} rowH={36} inset={0} /></View> : secrets.map(sc => (
          <Row key={sc.name} icon="hash" label={sc.name} value={sc.allowed ? `${sc.hint} · ${t('settings.keys.assistants', 'assistants')}` : sc.hint}
            onPress={() => { setError(null); setEditing({ name: sc.name, value: '', isNew: false, allowed: sc.allowed }); }} />
        ))}
        <Row icon="plus" label={t('settings.keys.add', 'Add a secret')} onPress={() => { setError(null); setEditing({ name: '', value: '', isNew: true, allowed: false }); }} />
      </Card>
      <Footnote>
        {t('settings.keys.secretsNote', 'Values stay in the phone\'s keychain and are never shown again. An assistant you allow uses a secret by name ($NAME): the value goes straight to the command as an environment variable, and is hidden from any output.')}
      </Footnote>

      {!!editing && (
        <BottomSheet visible onClose={() => setEditing(null)} snapTo={0.5} expandable={false} eager avoidKeyboard>
          <View style={st.pad}>
            <Text style={[st.title, { color: c.textPrimary }]}>{editing.isNew ? t('settings.keys.add', 'Add a secret') : editing.name}</Text>
            {editing.isNew && (
              <TextInput value={editing.name} onChangeText={v => setEditing(e => (e ? { ...e, name: v.toUpperCase().replace(/[^A-Z0-9_]/g, '_') } : e))}
                placeholder="RUNPOD_API_KEY" placeholderTextColor={c.textGhost} autoCapitalize="characters" autoCorrect={false}
                style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
            )}
            <TextInput value={editing.value} onChangeText={v => setEditing(e => (e ? { ...e, value: v } : e))} secureTextEntry autoCorrect={false} autoCapitalize="none"
              placeholder={editing.isNew ? t('settings.keys.value', 'Value') : t('settings.keys.newValue', 'New value')}
              placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
            {/* Assistants use a secret by NAME; the value goes to the command, never to the model. */}
            <View style={st.allowRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14.5, color: c.textPrimary }}>{t('settings.keys.allow', 'Assistants may use it')}</Text>
                <Text style={{ fontSize: 12, color: c.textGhost, marginTop: 2 }}>{t('settings.keys.allowHint', 'By name, in commands and workflows on your machines. They never see the value.')}</Text>
              </View>
              <Toggle value={!!editing.allowed} onValueChange={v => setEditing(e => (e ? { ...e, allowed: v } : e))} accessibilityLabel={t('settings.keys.allow', 'Assistants may use it')} />
            </View>
            {!!error && <Text style={{ color: c.danger, fontSize: 12.5 }}>{error}</Text>}
            <View style={st.buttons}>
              {!editing.isNew && (
                <Pressable onPress={remove} style={[st.btn, { borderColor: c.danger }]}><Text style={{ color: c.danger, fontWeight: '700' }}>{t('common.delete', 'Delete')}</Text></Pressable>
              )}
              <Pressable onPress={save} disabled={!canSave}
                style={[st.btn, { backgroundColor: c.accent, borderColor: c.accent, opacity: canSave ? 1 : 0.4 }]}>
                <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('common.save', 'Save')}</Text>
              </Pressable>
            </View>
          </View>
        </BottomSheet>
      )}
    </SettingsPage>
  );
}

const st = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  title: { fontSize: 17, fontWeight: '700' },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  allowRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  btn: { paddingHorizontal: 18, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
