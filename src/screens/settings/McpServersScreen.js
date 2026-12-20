/**
 * Settings → MCP servers: tools on other services (GitHub, a database, your
 * own server…) that assistants can use through the Model Context Protocol.
 *
 *   list     each server: its tool count, who may use it, how calls are approved
 *   editor   name · URL (Streamable HTTP, usually …/mcp) · token (keychain) ·
 *            the header it goes in · Available to (every assistant / the ones
 *            you choose in the assistant's editor) · Approval · Test (connects
 *            and lists its tools) · On/off · Remove
 *
 * One file for both: the editor is the same route with an id (or "new").
 */
import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, ActivityIndicator } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import useT from '../../i18n/useT';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, Segmented, Toggle } from '../../components/settings/SettingsPrimitives';
import { PillButton } from '../../components/chrome/BarKit';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { upsertServer, removeServer, setServerTools, MCP_APPROVALS } from '../../store/slices/mcpSlice';
import { saveKey, loadKey, deleteKey } from '../../services/llm/secrets';
import { testServer, forgetServer } from '../../services/mcp/client';
import { instantBack } from '../../features/navigation/instantBack';
import { generateLocalId } from '../../utils/guestId';
import Skeleton from '../../components/ui/Skeleton';
import { skeletonRows } from '../../features/servers/useServerAi';
import ActionSheet from '../../components/ui/ActionSheet';
import { useServerAi } from '../../features/servers/useServerAi';
import { putMcpWithToken, deleteMcp, bringMcp, slugOf } from '../../services/server/serverAi';
import { cleanKeyName } from '../../services/server/hostRuns';
import { serverText } from '../../services/server/protocol';

const EMPTY = [];

function approvalLabel(t, a) {
  return a === 'ask' ? t('settings.mcp.askAll', 'Every call')
    : a === 'never' ? t('settings.mcp.askNever', 'Never')
      : t('settings.mcp.askWrites', 'Changes only');
}

/**
 * A SERVER's MCP servers (round 41 P3): the same list and the same editor —
 * on its host. No "available to" or approval there: which assistant may use
 * one is set per assistant (its Settings), and the host calls it while
 * answering. The editor's Test runs from this phone with a token typed here.
 */
function ServerMcpList({ navigation, serverId }) {
  const theme = useTheme();
  const t = useT();
  const sv = useServerAi(serverId, { providers: false, mcp: true });
  const [bring, setBring] = useState(false);
  const mine = useSelector(st => st.mcp?.servers || EMPTY);
  if (!sv?.server) return null;
  return (
    <SettingsPage title={t('settings.nav.mcp', 'MCP servers')} subtitle={t('serverAi.mcpSub', 'Tools {{server}}\'s assistants may use on the host', { server: sv.server.name })} icon="server">
      <SectionHeader title={t('settings.mcp.servers', 'Servers')} />
      <Card>
        {sv.mcp === null ? <Skeleton.Rows rows={skeletonRows(sv.server?.id, 'mcp')} rowH={44} inset={12} /> : sv.mcp.map(m => (
          <Row key={m.id} icon="server" label={m.name || m.url}
            value={[Array.isArray(m.tools) ? t('settings.mcp.nTools', '{{n}} tools', { n: m.tools.length }) : t('serverAi.allTools', 'all its tools'), sv.manage ? m.secret : null].filter(Boolean).join(' · ')}
            onPress={sv.manage ? () => navigation.navigate('SettingsMcpEdit', { serverId, serverMcp: m }) : undefined} />
        ))}
        {sv.manage && <Row icon="plus" iconColor={theme.colors.accent} label={t('settings.mcp.add', 'Add an MCP server')}
          value={t('settings.mcp.addHint', 'Its URL (Streamable HTTP) and a token')} onPress={() => navigation.navigate('SettingsMcpEdit', { serverId, serverMcp: null })} />}
        {sv.manage && <Row icon="smartphone" label={t('hostKeys.bring', 'From this phone')} value={t('serverAi.bringMcpHint', 'One of your MCP servers, its token sealed to the host')} onPress={() => setBring(true)} />}
      </Card>
      {!!sv.error && <Text style={{ color: theme.colors.danger, fontSize: 12.5, paddingHorizontal: 20 }}>{sv.error}</Text>}
      <Footnote>{t('serverAi.mcpNote', 'An assistant uses an MCP server only when it is chosen in that assistant\'s settings. The host calls it while answering; its token is opened only for those calls.')}</Footnote>
      <ActionSheet visible={bring} onClose={() => setBring(false)} title={t('hostKeys.bring', 'From this phone')}
        actions={mine.map(m => ({ id: m.id, icon: 'server', label: m.name || m.url, hint: m.name ? m.url : null, run: () => { setBring(false); bringMcp(sv.server, m).then(sv.reload).catch(e => sv.setError(serverText(e))); } }))} />
    </SettingsPage>
  );
}

function ServerMcpEdit({ navigation, serverId, existing }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const server = useSelector(st => (st.contacts?.servers || []).find(x => x.id === serverId) || null);
  const [name, setName] = useState(existing?.name || '');
  const [url, setUrl] = useState(existing?.url || '');
  const [token, setToken] = useState('');
  const [allowed, setAllowed] = useState(() => (Array.isArray(existing?.tools) ? existing.tools : null));   // null: every tool
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const valid = /^https?:\/\/\S+$/i.test(url.trim());
  const test = async () => {
    if (!valid) return;
    setTesting(true); setResult(null);
    try { setResult(await testServer({ id: `srvtest_${serverId}`, name, url: url.trim(), authHeader: 'Authorization' }, token || null)); } finally { setTesting(false); }
  };
  const save = async () => {
    if (!valid || !server || busy) return;
    setBusy(true); setError(null);
    const nm = name.trim() || (() => { try { return new URL(url.trim()).host; } catch { return 'MCP'; } })();
    try {
      await putMcpWithToken(server, {
        ...(existing ? { id: existing.id } : { id: slugOf(nm, 'mcp') }), name: nm, url: url.trim(),
        secret: existing?.secret || (token ? cleanKeyName(`${nm}_TOKEN`) : null), tools: allowed,
      }, token.trim() || null);
      instantBack(navigation);
    } catch (e) { setError(serverText(e)); } finally { setBusy(false); }
  };
  const destroy = () => ConfirmDialogService.show({
    title: t('settings.mcp.removeTitle', 'Remove this server?'), confirmLabel: t('common.delete', 'Delete'), destructive: true,
    onConfirm: async () => { try { await deleteMcp(server, existing.id); instantBack(navigation); } catch (e) { setError(serverText(e)); } },
  });
  const input = [st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated }];
  const tools = result?.tools || (allowed || []).map(n => ({ name: n }));
  const isOn = (n) => !allowed || allowed.includes(n);
  const flip = (n) => {
    const every = (result?.tools || []).map(x => x.name);
    const cur = allowed || every;
    const next = cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n];
    setAllowed(every.length && next.length === every.length ? null : next);
  };
  return (
    <SettingsPage title={existing ? t('settings.mcp.edit', 'MCP server') : t('settings.mcp.add', 'Add an MCP server')} icon="server"
      subtitle={server ? t('serverAi.mcpSub', 'Tools {{server}}\'s assistants may use on the host', { server: server.name }) : null}
      right={<PillButton theme={theme} icon="check" tint={c.accent} onPress={save} disabled={!valid || busy} label={t('common.save', 'Save')} />}>
      <SectionHeader title={t('settings.mcp.details', 'Details')} />
      <View style={st.fields}>
        <Text style={[st.label, { color: c.textSecondary }]}>{t('settings.mcp.name', 'Name')}</Text>
        <TextInput style={input} value={name} onChangeText={setName} placeholder="GitHub" placeholderTextColor={c.textGhost} autoCorrect={false} />
        <Text style={[st.label, { color: c.textSecondary }]}>{t('settings.mcp.url', 'URL')}</Text>
        <TextInput style={input} value={url} onChangeText={setUrl} placeholder="https://example.com/mcp" placeholderTextColor={c.textGhost} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Text style={[st.label, { color: c.textSecondary }]}>{t('settings.mcp.token', 'Token')}</Text>
        <TextInput style={input} value={token} onChangeText={setToken} secureTextEntry autoCapitalize="none" autoCorrect={false}
          placeholder={existing?.secret ? t('settings.mcp.tokenOnHost', 'Sealed on the host — type to replace') : t('settings.mcp.tokenNone', 'None (or paste one)')} placeholderTextColor={c.textGhost} />
        <Text style={{ fontSize: 12, color: c.textGhost }}>{t('serverAi.mcpTokenHint2', 'Sealed to the host on this phone and bound to this address: it is sent only there, as a bearer token.')}</Text>
      </View>
      <Card>
        <Row icon="zap" label={t('settings.mcp.test', 'Test')} value={t('serverAi.mcpTestHint', 'Connect from this phone and list its tools (with the token typed above)')}
          onPress={valid && !testing ? test : undefined} right={testing ? <ActivityIndicator size="small" color={c.accent} /> : undefined} />
      </Card>
      {!!result && (
        <View style={[st.result, { borderColor: result.ok ? c.accent : c.danger }]}>
          <Feather name={result.ok ? 'check-circle' : 'alert-triangle'} size={15} color={result.ok ? c.accent : c.danger} />
          <Text style={{ flex: 1, fontSize: 13, color: c.textPrimary }}>{result.text}</Text>
        </View>
      )}
      {!!tools.length && (<>
        <SectionHeader title={t('serverAi.mcpAllowed', 'Tools assistants may use')} hint={allowed ? t('serverAi.mcpSome', '{{n}} chosen', { n: allowed.length }) : t('serverAi.allTools', 'all its tools')} />
        <Card>
          {tools.slice(0, 80).map(tool => (
            <Row key={tool.name} icon="tool" label={tool.name} value={tool.description || undefined}
              right={<Toggle value={isOn(tool.name)} disabled={!result?.tools} onValueChange={() => flip(tool.name)} />} />
          ))}
        </Card>
      </>)}
      {!!error && <Text style={{ color: c.danger, fontSize: 12.5, paddingHorizontal: 20, marginTop: 6 }}>{error}</Text>}
      {!!existing && (
        <Card>
          <Row icon="trash-2" danger label={t('settings.mcp.remove', 'Remove this server')} onPress={destroy} />
        </Card>
      )}
    </SettingsPage>
  );
}

export function McpServersScreen({ navigation, route }) {
  if (route?.params?.serverId) return <ServerMcpList navigation={navigation} serverId={route.params.serverId} />;
  return <PhoneMcpServers navigation={navigation} />;
}

function PhoneMcpServers({ navigation }) {
  const theme = useTheme();
  const t = useT();
  const servers = useSelector(st => st.mcp?.servers || EMPTY);
  return (
    <SettingsPage title={t('settings.nav.mcp', 'MCP servers')} subtitle={t('settings.mcp.subtitle', 'Tools on other services, for your assistants')} icon="server">
      <SectionHeader title={t('settings.mcp.servers', 'Servers')} />
      <Card>
        {servers.map(sv => (
          <Row key={sv.id} icon="server" iconColor={sv.enabled === false ? undefined : sv.status?.ok ? theme.colors.accent : undefined}
            label={sv.name || sv.url}
            value={[
              sv.enabled === false ? t('settings.mcp.off', 'off') : null,
              sv.tools?.length ? t('settings.mcp.nTools', '{{n}} tools', { n: sv.tools.length }) : t('settings.mcp.notTested', 'not tested'),
              sv.everyone ? t('settings.mcp.everyone', 'every assistant') : t('settings.mcp.chosen', 'chosen assistants'),
              `${t('settings.mcp.approval', 'Ask')}: ${approvalLabel(t, sv.approval)}`,
            ].filter(Boolean).join(' · ')}
            onPress={() => navigation.navigate('SettingsMcpEdit', { id: sv.id })} />
        ))}
        <Row icon="plus" iconColor={theme.colors.accent} label={t('settings.mcp.add', 'Add an MCP server')}
          value={t('settings.mcp.addHint', 'Its URL (Streamable HTTP) and a token')} onPress={() => navigation.navigate('SettingsMcpEdit', { id: null })} />
      </Card>
      <Footnote>
        {t('settings.mcp.footnote', 'An assistant sees a server marked "Every assistant", or one you choose in its editor (MCP servers). It gets the server\'s tool names, reads a tool\'s parameters only when it needs them, and calls that may change something wait for your approval unless you set otherwise. Tokens stay in the device keychain.')}
      </Footnote>
    </SettingsPage>
  );
}

export function McpServerEditScreen({ navigation, route }) {
  if (route?.params?.serverId) return <ServerMcpEdit navigation={navigation} serverId={route.params.serverId} existing={route.params.serverMcp || null} />;
  return <PhoneMcpEdit navigation={navigation} route={route} />;
}

function PhoneMcpEdit({ navigation, route }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const dispatch = useDispatch();
  const id0 = route.params?.id || null;
  const existing = useSelector(st => (st.mcp?.servers || EMPTY).find(x => x.id === id0)) || null;
  const [id] = useState(() => id0 || `mcp_${generateLocalId()}`);
  const [name, setName] = useState(existing?.name || '');
  const [url, setUrl] = useState(existing?.url || '');
  const [token, setToken] = useState('');
  const [authHeader, setAuthHeader] = useState(existing?.authHeader || 'Authorization');
  const [everyone, setEveryone] = useState(existing?.everyone ?? false);
  const [approval, setApproval] = useState(existing?.approval || 'writes');
  const [enabled, setEnabled] = useState(existing?.enabled !== false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);   // { ok, text, tools }

  const draft = useMemo(() => ({
    id, name: name.trim() || (() => { try { return new URL(url.trim()).host; } catch { return 'MCP server'; } })(),
    url: url.trim(), authHeader: authHeader.trim() || 'Authorization', everyone, approval, enabled,
  }), [id, name, url, authHeader, everyone, approval, enabled]);
  const valid = /^https?:\/\/\S+$/i.test(draft.url);

  const test = useCallback(async () => {
    if (!valid) return;
    setTesting(true); setResult(null);
    try {
      const key = token || (existing?.hasToken ? await loadKey(`mcp_${id}`) : null);
      forgetServer(id);
      const r = await testServer(draft, key);
      setResult(r);
      if (existing) dispatch(setServerTools({ id, tools: r.tools, ok: r.ok, text: r.text }));
    } finally { setTesting(false); }
  }, [valid, token, existing, id, draft, dispatch]);

  const save = useCallback(async () => {
    if (!valid) return;
    if (token) await saveKey(`mcp_${id}`, token);
    const hasToken = !!token || !!existing?.hasToken;
    dispatch(upsertServer({ ...draft, hasToken }));
    if (result) dispatch(setServerTools({ id, tools: result.tools, ok: result.ok, text: result.text }));
    forgetServer(id);
    instantBack(navigation);
  }, [valid, token, id, existing, draft, result, dispatch, navigation]);

  const destroy = useCallback(() => {
    ConfirmDialogService.show({
      title: t('settings.mcp.removeTitle', 'Remove this server?'),
      message: t('settings.mcp.removeBody', 'Its token is deleted from this device, and no assistant can use it any more.'),
      confirmLabel: t('common.delete', 'Delete'),
      destructive: true,
      onConfirm: async () => {
        await deleteKey(`mcp_${id}`).catch(() => {});
        forgetServer(id);
        dispatch(removeServer(id));
        instantBack(navigation);
      },
    });
  }, [dispatch, id, navigation, t]);

  const input = [st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgElevated }];
  const tools = result?.tools || existing?.tools || EMPTY;

  return (
    <SettingsPage
      title={existing ? t('settings.mcp.edit', 'MCP server') : t('settings.mcp.add', 'Add an MCP server')}
      icon="server"
      right={<PillButton theme={theme} icon="check" tint={c.accent} onPress={save} disabled={!valid} label={t('common.save', 'Save')} />}
    >
      <SectionHeader title={t('settings.mcp.details', 'Details')} />
      <View style={st.fields}>
        <Text style={[st.label, { color: c.textSecondary }]}>{t('settings.mcp.name', 'Name')}</Text>
        <TextInput style={input} value={name} onChangeText={setName} placeholder="GitHub" placeholderTextColor={c.textGhost} autoCorrect={false} />
        <Text style={[st.label, { color: c.textSecondary }]}>{t('settings.mcp.url', 'URL')}</Text>
        <TextInput style={input} value={url} onChangeText={setUrl} placeholder="https://example.com/mcp" placeholderTextColor={c.textGhost}
          autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Text style={[st.label, { color: c.textSecondary }]}>{t('settings.mcp.token', 'Token')}</Text>
        <TextInput style={input} value={token} onChangeText={setToken} secureTextEntry autoCapitalize="none" autoCorrect={false}
          placeholder={existing?.hasToken ? t('settings.mcp.tokenKept', 'Stored — type to replace') : t('settings.mcp.tokenNone', 'None (or paste one)')} placeholderTextColor={c.textGhost} />
        <Text style={[st.label, { color: c.textSecondary }]}>{t('settings.mcp.header', 'Sent as header')}</Text>
        <TextInput style={input} value={authHeader} onChangeText={setAuthHeader} autoCapitalize="none" autoCorrect={false} placeholder="Authorization" placeholderTextColor={c.textGhost} />
        <Text style={{ fontSize: 12, color: c.textGhost }}>{t('settings.mcp.headerHint', 'Authorization sends "Bearer <token>". Some servers want another header, such as X-API-Key.')}</Text>
      </View>

      <SectionHeader title={t('settings.mcp.who', 'Available to')} />
      <View style={st.pad}>
        <Segmented options={['all', 'chosen']} value={everyone ? 'all' : 'chosen'} onChange={v => setEveryone(v === 'all')}
          format={v => (v === 'all' ? t('settings.mcp.everyoneLong', 'Every assistant') : t('settings.mcp.chosenLong', 'Assistants I choose'))} />
        <Text style={[st.hint, { color: c.textGhost }]}>
          {everyone ? t('settings.mcp.everyoneHint', 'Every assistant can use it.')
            : t('settings.mcp.chosenHint', 'Only assistants you pick in their editor (MCP servers) can use it.')}
        </Text>
      </View>

      <SectionHeader title={t('settings.mcp.approvalTitle', 'Ask before a call')} />
      <View style={st.pad}>
        <Segmented options={MCP_APPROVALS} value={approval} onChange={setApproval} format={v => approvalLabel(t, v)} />
        <Text style={[st.hint, { color: c.textGhost }]}>
          {approval === 'ask' ? t('settings.mcp.askAllHint', 'You approve every call, with its arguments.')
            : approval === 'never' ? t('settings.mcp.askNeverHint', 'Calls run without asking. Only for servers you fully trust.')
              : t('settings.mcp.askWritesHint', 'Tools the server marks read-only run at once; anything else waits for you.')}
        </Text>
      </View>

      <Card>
        <Row icon="power" label={t('settings.mcp.enabled', 'On')} value={enabled ? t('settings.mcp.enabledHint', 'Assistants can use it') : t('settings.mcp.disabledHint', 'Kept, but no assistant sees it')}
          right={<Toggle value={enabled} onValueChange={setEnabled} />} />
        <Row icon="zap" label={t('settings.mcp.test', 'Test')} value={t('settings.mcp.testHint', 'Connect and list its tools')}
          onPress={valid && !testing ? test : undefined} right={testing ? <ActivityIndicator size="small" color={c.accent} /> : undefined} />
      </Card>

      {!!result && (
        <View style={[st.result, { borderColor: result.ok ? c.accent : c.danger }]}>
          <Feather name={result.ok ? 'check-circle' : 'alert-triangle'} size={15} color={result.ok ? c.accent : c.danger} />
          <Text style={{ flex: 1, fontSize: 13, color: c.textPrimary }}>{result.text}</Text>
        </View>
      )}

      {!!tools.length && (<>
        <SectionHeader title={t('settings.mcp.toolsTitle', 'Its tools ({{n}})', { n: tools.length })} />
        <View style={[st.tools, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
          {tools.slice(0, 60).map((tool, i) => (
            <View key={tool.name} style={[st.tool, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.textPrimary }}>
                {tool.name}
                {tool.readOnly ? <Text style={{ fontWeight: '500', color: c.textGhost }}>{`  ${t('settings.mcp.readOnly', 'read-only')}`}</Text> : null}
              </Text>
              {!!tool.description && <Text style={{ fontSize: 12, color: c.textSecondary }} numberOfLines={2}>{tool.description}</Text>}
            </View>
          ))}
        </View>
      </>)}

      {!!existing && (
        <Card>
          <Row icon="trash-2" danger label={t('settings.mcp.remove', 'Remove this server')} onPress={destroy} />
        </Card>
      )}
    </SettingsPage>
  );
}

export default McpServersScreen;

const st = StyleSheet.create({
  fields: { paddingHorizontal: 20, gap: 6 },
  label: { fontSize: 12, marginTop: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  pad: { paddingHorizontal: 20, gap: 8 },
  hint: { fontSize: 12, lineHeight: 17 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
  tools: { marginHorizontal: 16, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  tool: { paddingHorizontal: 12, paddingVertical: 9, gap: 2 },
});
