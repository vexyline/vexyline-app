/**
 * Security and secrets → Proxies: a LIST of HTTP / SOCKS proxies, in order.
 * The first that works is used (fallback); if none works the first stays on
 * — requests fail rather than going direct. The switch turns proxying off
 * WITHOUT losing the list. Passwords live in the secure store.
 */
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';
import { SectionHeader, Card, Footnote, Toggle } from './SettingsPrimitives';
import { proxyModuleAvailable, proxyConfigFrom } from '../../services/network/nativeProxy';
import { parseProxyString } from '../../services/network/proxy';
import { checkProxies, saveNetProxy, deleteNetProxy } from '../../services/network/proxyManager';
import { setNetProxyOn, upsertNetProxy, moveNetProxy } from '../../store/slices/privacySlice';
import { t as tx } from '../../i18n';

const EMPTY = [];

export default function NativeProxySection({ theme, t }) {
  const c = theme.colors;
  const dispatch = useDispatch();
  const on = useSelector(s => !!s.privacy.netProxyOn);
  const list = useSelector(s => s.privacy.netProxies) || EMPTY;
  const activeId = useSelector(s => s.privacy.netActiveId);
  const status = useSelector(s => s.privacy.netStatus) || {};
  const [editing, setEditing] = useState(null);   // null | 'new' | proxy
  const [checking, setChecking] = useState(false);

  const check = async () => { setChecking(true); await checkProxies().catch(() => {}); setChecking(false); };
  const toggleAll = (v) => { dispatch(setNetProxyOn(v)); setTimeout(check, 0); };

  if (!proxyModuleAvailable()) {
    return (
      <>
        <SectionHeader title={t('proxy.title', 'Proxies')} />
        <Card><Text style={{ padding: 14, fontSize: 13.5, color: c.textGhost }}>{t('proxy.noModule', 'Not in this build — rebuild the app to use a proxy.')}</Text></Card>
      </>
    );
  }

  return (
    <>
      <SectionHeader title={t('proxy.title', 'Proxies')} />
      <Card>
        <View style={st.row}>
          <Text style={{ flex: 1, fontSize: 15, color: c.textPrimary }}>{t('proxy.use', 'Use a proxy')}</Text>
          <Toggle value={on} onValueChange={toggleAll} />
        </View>
        {list.map((p, i) => {
          const ststate = status[p.id];
          const active = on && activeId === p.id;
          return (
            <View key={p.id} style={[st.item, { borderTopColor: c.border }]}>
              <View style={[st.dot, { backgroundColor: !p.enabled ? c.border : ststate?.ok ? c.accent : ststate ? c.danger : c.textGhost }]} />
              <Pressable style={{ flex: 1 }} onPress={() => setEditing(p)}>
                <Text style={{ fontSize: 14.5, color: c.textPrimary, fontWeight: active ? '700' : '500' }} numberOfLines={1}>
                  {p.name || `${p.host}:${p.port}`}{active ? `  · ${t('proxy.inUse', 'in use')}` : ''}
                </Text>
                <Text style={{ fontSize: 12, color: c.textGhost }} numberOfLines={1}>
                  {`${p.type === 'socks' ? 'SOCKS5' : 'HTTP'} · ${p.host}:${p.port}${p.username ? ' · login' : ''}${ststate ? ` · ${ststate.ok ? '✓' : '✗'} ${ststate.text}` : ''}`}
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={tx('common.moveUp', 'Move up')} hitSlop={6} disabled={i === 0} onPress={() => dispatch(moveNetProxy({ id: p.id, by: -1 }))} style={st.icon}>
                <Feather name="chevron-up" size={16} color={i === 0 ? c.border : c.textSecondary} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={tx('common.moveDown', 'Move down')} hitSlop={6} disabled={i === list.length - 1} onPress={() => dispatch(moveNetProxy({ id: p.id, by: 1 }))} style={st.icon}>
                <Feather name="chevron-down" size={16} color={i === list.length - 1 ? c.border : c.textSecondary} />
              </Pressable>
              <Toggle value={p.enabled !== false} onValueChange={v => { dispatch(upsertNetProxy({ id: p.id, enabled: v })); setTimeout(check, 0); }} />
            </View>
          );
        })}
        <View style={[st.actions, { borderTopColor: c.border }]}>
          <Pressable onPress={() => setEditing('new')} style={({ pressed }) => [st.btn, { borderColor: c.border }, pressed && { opacity: 0.7 }]}>
            <Feather name="plus" size={15} color={c.textSecondary} /><Text style={{ color: c.textSecondary, fontWeight: '700' }}>{t('proxy.add', 'Add a proxy')}</Text>
          </Pressable>
          <Pressable onPress={check} disabled={checking || !list.length} style={({ pressed }) => [st.btn, { borderColor: c.border }, (pressed || !list.length) && { opacity: 0.6 }]}>
            {checking ? <ActivityIndicator size="small" color={c.textSecondary} /> : <Feather name="activity" size={15} color={c.textSecondary} />}
            <Text style={{ color: c.textSecondary, fontWeight: '700' }}>{t('proxy.check', 'Check now')}</Text>
          </Pressable>
        </View>
      </Card>
      {!!editing && <ProxyForm proxy={editing === 'new' ? null : editing} theme={theme} t={t} onClose={() => { setEditing(null); setTimeout(check, 0); }} />}
      <Footnote>
        {t('proxy.note2', 'Every request the app makes goes through the first proxy in the list that works (the app checks when it starts and when you come back to it). If none works, requests fail rather than going direct. SOCKS5 looks up addresses through the proxy. Passwords are stored encrypted. Turning "Use a proxy" off keeps your list. On iPhone, a change applies after restarting the app.')}
      </Footnote>
    </>
  );
}

function ProxyForm({ proxy, theme, t, onClose }) {
  const c = theme.colors;
  const [input, setInput] = useState(proxy ? `${proxy.type === 'socks' ? 'socks5' : 'http'}://${proxy.host}:${proxy.port}` : '');
  const [name, setName] = useState(proxy?.name || '');
  const [username, setUsername] = useState(proxy?.username || '');
  const [password, setPassword] = useState('');
  const [bypass, setBypass] = useState(proxy?.bypassLocal !== false);
  const [error, setError] = useState(null);
  const parsed = input.trim() ? parseProxyString(input) : null;
  const field = [st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }];

  const save = async () => {
    const cfg = proxyConfigFrom(input, { username, password, bypassLocal: bypass });
    if (cfg.error) { setError(cfg.error); return; }
    const id = proxy?.id || `px_${Date.now().toString(36)}`;
    await saveNetProxy({ id, name: name.trim(), type: cfg.type, host: cfg.host, port: cfg.port, username: cfg.username, bypassLocal: bypass, enabled: proxy?.enabled !== false }, cfg.password);
    onClose();
  };

  return (
    <Card>
      <View style={{ padding: 14, gap: 8 }}>
        <Text style={{ fontSize: 15, fontWeight: '800', color: c.textPrimary }}>{proxy ? t('proxy.edit', 'Edit proxy') : t('proxy.add', 'Add a proxy')}</Text>
        <TextInput style={field} value={input} onChangeText={setInput} autoCapitalize="none" autoCorrect={false} placeholder="socks5://user:pass@host:1080 · http://host:8080" placeholderTextColor={c.textGhost} />
        {!!parsed && <Text style={{ fontSize: 12, color: parsed.kind === 'http' || parsed.kind === 'socks' ? c.accent : c.danger }}>{parsed.kind === 'unknown' || parsed.kind === 'relay' ? t('proxy.notProxy', 'Not a proxy address.') : `${parsed.kind === 'socks' ? 'SOCKS5' : 'HTTP'} · ${parsed.host}:${parsed.port}${parsed.user ? ` · user ${parsed.user}` : ''}`}</Text>}
        <TextInput style={field} value={name} onChangeText={setName} placeholder={t('proxy.name', 'Name (optional)')} placeholderTextColor={c.textGhost} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput style={[field, { flex: 1 }]} value={username} onChangeText={setUsername} autoCapitalize="none" placeholder={t('proxy.user', 'Username (optional)')} placeholderTextColor={c.textGhost} />
          <TextInput style={[field, { flex: 1 }]} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" placeholder={proxy?.username ? t('proxy.passKeep', 'Password (unchanged)') : t('proxy.pass', 'Password')} placeholderTextColor={c.textGhost} />
        </View>
        <View style={st.row2}>
          <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }}>{t('proxy.bypass', 'Skip it for my local network')}</Text>
          <Toggle value={bypass} onValueChange={setBypass} />
        </View>
        {!!error && <Text style={{ fontSize: 12.5, color: c.danger }}>{error}</Text>}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {!!proxy && (
            <Pressable onPress={async () => { await deleteNetProxy(proxy.id); onClose(); }} style={[st.btn, { borderColor: c.border }]}>
              <Feather name="trash-2" size={15} color={c.danger} /><Text style={{ color: c.danger, fontWeight: '700' }}>{t('common.delete', 'Delete')}</Text>
            </Pressable>
          )}
          <Pressable onPress={onClose} style={[st.btn, { borderColor: c.border }]}><Text style={{ color: c.textSecondary, fontWeight: '700' }}>{t('common.cancel', 'Cancel')}</Text></Pressable>
          <Pressable onPress={save} style={[st.btn, { backgroundColor: c.accent, borderColor: c.accent }]}><Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('common.save', 'Save')}</Text></Pressable>
        </View>
      </View>
    </Card>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 14, paddingRight: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  dot: { width: 8, height: 8, borderRadius: 4 },
  icon: { width: 26, height: 30, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: StyleSheet.hairlineWidth },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1 },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 12, height: 42, paddingVertical: 0, fontSize: 14, textAlignVertical: 'center', includeFontPadding: false },
});
