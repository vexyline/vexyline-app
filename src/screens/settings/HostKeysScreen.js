/**
 * KEYS ON A HOST (round 37 P1) — provider keys your assistants use when they
 * answer on the host. Sealed there (encrypted with the host's master key, kept
 * outside its database), used by NAME, never shown again: this screen can add,
 * replace or remove one, not read it.
 *
 * With `serverId` it is the server's SECRETS (round 39 S1) — the same screen,
 * named for what they are (provider keys, MCP tokens, anything its assistants
 * need), with "From this phone": one of your secrets or provider keys, sealed
 * to the host on this phone. Every value leaves the phone sealed to the host's
 * own key (sealTo.js); its fingerprint is shown to compare with the host's.
 *
 *   navigate('HostKeys', { instanceId, serverId? })
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import BottomSheet from '../../components/ui/BottomSheet';
import Skeleton from '../../components/ui/Skeleton';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { listKeys, putKey, deleteKey, cleanKeyName, sealingOf } from '../../services/server/hostRuns';
import { bringSecret, bringConnection } from '../../services/server/serverAi';
import { listSecretNames } from '../../services/secrets/envSecrets';
import ActionSheet from '../../components/ui/ActionSheet';
import { serverText } from '../../services/server/protocol';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

export function KeySheet({ initial = null, onSaved, onClose, instanceId, serverId = null, c, t }) {
  const [name, setName] = useState(initial?.name || '');
  const [value, setValue] = useState('');
  // A server's secret says where it may be sent (round 40): only there will the host send it.
  const [forText, setForText] = useState((initial?.for || []).join(', '));
  const forUrls = forText.split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const ok = !!cleanKeyName(name) && value.trim().length > 0 && (!serverId || forUrls.length > 0) && !busy;
  const save = async () => {
    if (!ok) return;
    setBusy(true); setError(null);
    try { const k = await putKey(instanceId, cleanKeyName(name), value.trim(), serverId, forUrls); setValue(''); onSaved?.(k); onClose(); }
    catch (e) { setError(serverText(e)); } finally { setBusy(false); }
  };
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.55} expandable={false} eager avoidKeyboard>
      <View style={st.pad}>
        <Text style={[st.title, { color: c.textPrimary }]}>{initial ? t('hostKeys.replace', 'Replace {{name}}', { name: initial.name }) : t('hostKeys.add', 'Add a key')}</Text>
        {!initial && (
          <TextInput value={name} onChangeText={v => setName(cleanKeyName(v))} placeholder="OPENAI_KEY" placeholderTextColor={c.textGhost}
            autoCapitalize="characters" autoCorrect={false} style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
        )}
        <TextInput value={value} onChangeText={setValue} secureTextEntry autoCorrect={false} autoCapitalize="none"
          placeholder={t('hostKeys.paste', 'Paste the key')} placeholderTextColor={c.textGhost}
          style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
        {!!serverId && (
          <TextInput value={forText} onChangeText={setForText} autoCorrect={false} autoCapitalize="none" keyboardType="url"
            placeholder={t('hostKeys.forPlaceholder', 'Where it may be sent, e.g. https://api.openai.com')} placeholderTextColor={c.textGhost}
            style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
        )}
        <Text style={{ fontSize: 12, color: c.textGhost }}>{serverId
          ? t('hostKeys.forHint', 'The host sends it only to these addresses — a provider or tool pointed anywhere else cannot use it. Sealed to the host here, never shown again.')
          : t('hostKeys.sealHint', 'It goes to the host once, is sealed there, and is never shown again — not even to you.')}</Text>
        {!!error && <Text style={{ color: c.danger, fontSize: 12.5 }}>{error}</Text>}
        <View style={st.buttons}>
          <Pressable onPress={save} disabled={!ok} accessibilityRole="button"
            style={[st.btn, { backgroundColor: c.accent, borderColor: c.accent, opacity: ok ? 1 : 0.4 }]}>
            <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('common.save', 'Save')}</Text>
          </Pressable>
        </View>
      </View>
    </BottomSheet>
  );
}

const ago = (iso) => (iso ? new Date(iso).toLocaleDateString() : null);

export default function HostKeysScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const { instanceId, serverId = null } = useRoute().params || {};
  const inst = useSelector(st => (st.instances?.list || []).find(x => x.id === instanceId) || null);
  const server = useSelector(st => (serverId ? (st.contacts?.servers || []).find(x => x.id === serverId) : null));
  const [keys, setKeys] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);   // null | 'new' | key
  const [bring, setBring] = useState(null);       // the "From this phone" choices
  const connections = useSelector(st => st.connections?.connections || []);
  const sealing = sealingOf(instanceId);
  // Your secrets and provider keys on this phone, offered to the server.
  const openBring = async () => {
    const names = await listSecretNames().catch(() => []);
    setBring([
      ...connections.filter(x => x.hasKey && x.kind !== 'runner').map(x => ({ id: `c:${x.id}`, icon: 'cpu', label: t('hostKeys.fromProvider', '{{name}} — provider and its key', { name: x.label || x.kind }), run: () => doBring(() => bringConnection(server, x)) })),
      ...names.map(n => ({ id: `s:${n}`, icon: 'lock', label: t('hostKeys.fromSecret', '{{name}} — secret', { name: n }), run: () => { setBring(null); setTimeout(() => ConfirmDialogService.show({
        title: t('hostKeys.forTitle', 'Where may {{name}} be sent?', { name: n }),
        message: t('hostKeys.forBody', 'The address it is for (e.g. https://api.example.com). The host will send it nowhere else.'),
        input: { placeholder: 'https://', keyboardType: 'url' },
        confirmLabel: t('common.save', 'Save'),
        onConfirm: (url) => doBring(() => bringSecret(server, n, String(url || '').split(/[,\s]+/).filter(Boolean))),
      }), 250); } })),
    ]);
  };
  const doBring = async (fn) => { setBring(null); try { await fn(); load(); } catch (e) { setError(serverText(e)); } };
  const load = useCallback(() => { listKeys(instanceId, serverId).then(setKeys).catch((e) => { setKeys([]); setError(serverText(e)); }); }, [instanceId, serverId]);
  useEffect(() => { load(); }, [load]);
  const remove = (k) => ConfirmDialogService.show({
    title: t('hostKeys.removeTitle', 'Remove {{name}}?', { name: k.name }),
    message: t('hostKeys.removeBody', 'Assistants that use it stop answering on the host until a key with this name is added again.'),
    confirmLabel: t('common.delete', 'Delete'), destructive: true,
    onConfirm: async () => { try { await deleteKey(instanceId, k.name, serverId); load(); } catch (e) { setError(serverText(e)); } },
  });
  const where = server ? server.name : (inst?.name || t('hostKeys.host', 'your host'));
  return (
    <SettingsPage title={server ? t('serverAi.secrets', 'Secrets') : t('hostKeys.title', 'Keys on the host')}
      subtitle={server ? t('serverAi.secretsSub', 'Keys and tokens {{where}}\'s assistants use — by name, never shown', { where }) : t('hostKeys.subtitle', 'Provider keys {{where}} uses for assistants that answer there', { where })} icon={server ? 'lock' : 'key'}>
      <SectionHeader title={server ? t('serverAi.secretsList', 'The server\'s secrets') : t('hostKeys.yours', 'Your keys')} />
      <Card>
        {keys === null ? <View style={{ padding: 12 }}><Skeleton.Rows rows={2} rowH={36} inset={0} /></View> : keys.map(k => (
          <Row key={k.name} icon="key" label={k.name}
            value={[k.hint ? `…${k.hint}` : null, k.for?.length ? k.for.map(o => o.replace(/^https?:\/\//, '')).join(', ') : (server ? t('hostKeys.nowhere', 'not saved for an address') : null), k.lastUsedAt ? t('hostKeys.used', 'used {{when}}', { when: ago(k.lastUsedAt) }) : t('hostKeys.unused', 'not used yet')].filter(Boolean).join(' · ')}
            onPress={() => setEditing(k)}
            right={<Pressable onPress={() => remove(k)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.delete', 'Delete')}><Text style={{ color: c.danger, fontWeight: '700', fontSize: 13 }}>{t('common.delete', 'Delete')}</Text></Pressable>} />
        ))}
        <Row icon="plus" label={server ? t('serverAi.addSecret', 'Add a secret') : t('hostKeys.add', 'Add a key')} onPress={() => setEditing('new')} />
        {!!server && <Row icon="smartphone" label={t('hostKeys.bring', 'From this phone')} value={t('hostKeys.bringHint', 'Your provider keys and secrets, sealed to the host')} onPress={openBring} />}
      </Card>
      {!!sealing?.fingerprint && (
        <Footnote>{t('hostKeys.sealed', 'Sent sealed to this host\'s key {{fp}} — only it can open them. The host prints the same at start.', { fp: sealing.fingerprint })}</Footnote>
      )}
      {!!error && <Text style={{ color: c.danger, fontSize: 12.5, paddingHorizontal: 20 }}>{error}</Text>}
      <Footnote>
        {t('hostKeys.how', 'How it is kept: encrypted on the host with its master key, which is not in its database — a copied database or backup holds no usable key. No request returns it. It is opened only for the one model call that needs it, inside the host; the coding worker and any command it runs never see it.')}
      </Footnote>
      <Footnote>
        {t('hostKeys.honest', 'What no one can promise: the machine that calls the provider holds the key in memory while it calls. On your own host that machine is yours. On a server someone else runs, use a key with a spending limit — or let the assistant answer on your phone.')}
      </Footnote>
      <ActionSheet visible={!!bring} onClose={() => setBring(null)} title={t('hostKeys.bring', 'From this phone')}
        actions={(bring || []).length ? bring : [{ id: 'none', icon: 'info', label: t('hostKeys.bringNone', 'No provider keys or secrets on this phone'), run: () => setBring(null) }]} />
      {!!editing && <KeySheet initial={editing === 'new' ? null : editing} instanceId={instanceId} serverId={serverId} onSaved={load} onClose={() => setEditing(null)} c={c} t={t} />}
    </SettingsPage>
  );
}

const st = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  title: { fontSize: 17, fontWeight: '700' },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  btn: { paddingHorizontal: 18, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
