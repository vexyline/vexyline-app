/**
 * "CONNECT" (round 63; its own tab since round 66) — in the assistant editor, when it answers on a
 * host: tokens like a bot's — for an app's server, a website's chat bubble (its sites only), or an
 * AGENT (an MCP client such as Claude Code: talk to the assistant and/or call its tools) — what
 * those conversations may not use, and the app's own tools. Every conversation also appears among
 * your rooms; when you write there, the assistant steps back.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, TextInput, ActivityIndicator } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import { hostSpecOf, pushHostConfig } from '../../features/assistants/hostConfig';
import { updateContact } from '../../store/slices/contactsSlice';
import * as Clipboard from 'expo-clipboard';
import Feather from '@expo/vector-icons/Feather';
import { SectionHeader, Card, Segmented, Footnote } from '../settings/SettingsPrimitives';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import { can as canDo } from '../../services/server/serverSync';
import {
  listAppKeys, createAppKey, revokeAppKey, listAppTools, saveAppTool, deleteAppTool,
  originsFrom, widgetSnippet, apiExample, mcpSnippet, connectorUrl, GROUP_LABELS, SCOPE_LABELS,
} from '../../services/server/appAccess';

const EMPTY = [];
const KIND_LABEL = {
  widget: (t) => t('appAccess.kind.widget', 'Website'), secret: (t) => t('appAccess.kind.secret', 'App server'), agent: (t) => t('appAccess.kind.agent', 'Agent (MCP)'),
};

export default function AppAccess({ assistant, theme, t, server = null }) {
  const c = theme.colors;
  const hosts = useSelector(st => st.instances?.list || EMPTY);
  // Round 98: opened from a server, it is about that server — its host, its keys, its rooms.
  const host = (server && hosts.find(h => h.id === server.instanceId)) || hosts.find(h => h.id === assistant.hostInstance) || hosts[0] || null;
  const [keys, setKeys] = useState(null);
  const [groups, setGroups] = useState([]);
  const [tools, setTools] = useState([]);
  const [form, setForm] = useState(null);       // a new key being made
  const [shown, setShown] = useState(null);     // { key, kind } — once
  const [tool, setTool] = useState(null);       // a tool being added
  const [busy, setBusy] = useState(false);
  // Round 90: servers on this host where you may make rooms — its conversations can go there.
  const allServers = useSelector(st => st.contacts?.servers || EMPTY);
  const servers = allServers.filter(x => x.instanceId === host?.id && canDo(x, 'MANAGE_ROOMS'));
  // Round 136: building in a server also changes its Library.
  const buildServers = servers.filter(x => canDo(x, 'EDIT_NOTEBOOK'));

  const load = useCallback(() => {
    if (!host) return;
    listAppKeys(host.id, assistant.id).then(r => { setKeys((r.keys || []).filter(k => !server || k.server === server.id)); setGroups(r.groups || []); }).catch(() => setKeys(false));
    listAppTools(host.id, assistant.id).then(setTools).catch(() => {});
  }, [host, assistant.id, server?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  const run = async (fn, ok) => {
    if (busy) return null;
    setBusy(true);
    try { const r = await fn(); if (ok) notify({ kind: 'ok', icon: 'check', text: ok }); load(); return r; }
    catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); return null; }
    finally { setBusy(false); }
  };
  const copy = (text) => { Clipboard.setStringAsync(text).then(() => notify({ kind: 'ok', icon: 'copy', text: t('appAccess.copied', 'Copied') })); };
  // Round 109 — "That assistant is not yours when I try to create key in connect": a key needs the
  // assistant's settings ON THIS HOST, answering there — an assistant made on the phone, or added to a
  // server whose host never got them, had none. They are given to the host first (as "Answers on the
  // host" does), then the key is made. Its model only on this phone: said so (a host cannot run it).
  const dispatch = useDispatch();
  const connections = useSelector(st => st.connections?.connections || EMPTY);
  const makeKey = async (d) => {
    try { return await createAppKey(host.id, d); } catch (e) {
      const k = String(e?.key || '');
      if (k !== 'server.api.noAssistant' && k !== 'server.api.notOnHost') throw e;
      // Only for an assistant that is yours (not a server's copy of someone else's, nor an installed one).
      if (assistant.serverRef || assistant.source === 'installed') throw e;
      // Round 138: a key whose conversations are in a server is answered with the server's models (the
      // host takes it as it is); otherwise its own model must be one a host can run.
      if (!hostSpecOf(assistant, connections)) throw new Error(t('appAccess.phoneModel2', 'Its model runs on this phone — a host cannot answer for it. Choose a provider’s model in Model, or put its conversations in a server where it answers with the server’s models.'));
      const saved = await pushHostConfig(host.id, assistant, connections, { answersOn: 'host', withKeys: true });
      dispatch(updateContact({ id: assistant.id, answersOn: saved?.answersOn || 'host', hostInstance: host.id }));
      return createAppKey(host.id, d);
    }
  };

  // Round 133: no host yet — say what this tab is for and what it needs (it was a blank tab).
  if (!host) {
    return (
      <View>
        <SectionHeader title={t('appAccess.title2', 'Tokens')} hint={t('appAccess.hint2', 'Like a bot\'s token: let a website, another app or an agent (Claude Code, any MCP client) talk to this assistant. Each conversation also appears in your rooms — write there and the assistant steps back.')} />
        <Card>
          <View style={[st.pad, { flexDirection: 'row', gap: 12, alignItems: 'center' }]}>
            <Feather name="link-2" size={18} color={c.textSecondary} />
            <Text style={{ color: c.textSecondary, fontSize: 13.5, lineHeight: 19, flex: 1 }}>
              {t('appAccess.noHost', 'Apps and agents reach an assistant on a host. Sign in to Vexyline Cloud or add your own server (Settings → Connections), then turn on "Answers on" the host.')}
            </Text>
          </View>
        </Card>
      </View>
    );
  }
  const field = (props) => <TextInput placeholderTextColor={c.textGhost} {...props} style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }, props.style]} />;

  return (
    <View>
      <SectionHeader title={t('appAccess.title2', 'Tokens')} hint={t('appAccess.hint2', 'Like a bot\'s token: let a website, another app or an agent (Claude Code, any MCP client) talk to this assistant. Each conversation also appears in your rooms — write there and the assistant steps back.')} />
      <Card>
        {keys === null && <ActivityIndicator color={c.accent} style={{ margin: 14 }} />}
        {keys === false && <Text style={[st.pad, { color: c.textSecondary }]}>{t('appAccess.needsHost', 'Switch "Answers on" to the host first — apps reach the assistant there.')}</Text>}
        {!!keys && keys.map(k => (
          <View key={k.id} style={[st.line, { borderColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.textPrimary, fontWeight: '700' }}>{k.name} <Text style={{ color: c.textSecondary, fontWeight: '400' }}>· {(KIND_LABEL[k.kind] || KIND_LABEL.secret)(t)}</Text></Text>
              <Text style={{ color: c.textSecondary, fontSize: 12 }} numberOfLines={2}>{k.hint}… {k.kind === 'widget' ? `· ${k.origins.join(', ')}` : ''}{k.kind === 'agent' && k.scopes?.length ? `· ${k.scopes.map(x => (SCOPE_LABELS[x] ? SCOPE_LABELS[x](t) : x)).join(', ')}` : ''}{k.deny.length ? ` · ${t('appAccess.without', 'without')} ${k.deny.map(g => (GROUP_LABELS[g] ? GROUP_LABELS[g](t) : g)).join(', ')}` : ''}{k.server ? ` · ${t('appAccess.inServer', 'in {{name}}', { name: [allServers.find(x => x.id === k.server)?.name, (allServers.find(x => x.id === k.server)?.spaces || []).find(x => x.id === k.space)?.name].filter(Boolean).join(' / ') || k.server })}` : ''}</Text>
            </View>
            <Pressable onPress={() => run(() => revokeAppKey(host.id, k.id), t('appAccess.revoked', 'Key revoked'))} hitSlop={8} accessibilityRole="button">
              <Text style={{ color: c.danger, fontWeight: '700' }}>{t('appAccess.revoke', 'Revoke')}</Text>
            </Pressable>
          </View>
        ))}
        {!!keys && !form && (
          <Pressable onPress={() => setForm({ kind: 'widget', name: '', origins: '', deny: [], handoff: 'assistant', scopes: ['ask'], server: server?.id || null, space: null })} style={st.pad} accessibilityRole="button">
            <Text style={{ color: c.accent, fontWeight: '700' }}>+ {t('appAccess.newKey', 'New key')}</Text>
          </Pressable>
        )}
        {!!form && (
          <View style={[st.pad, { gap: 10 }]}>
            <Segmented options={['widget', 'secret', 'agent']} value={form.kind} onChange={(kind) => setForm(f => ({ ...f, kind }))}
              format={(v) => KIND_LABEL[v](t)} />
            {form.kind === 'agent' && (
              <View style={{ gap: 6 }}>
                <Text style={{ color: c.textSecondary, fontSize: 12.5 }}>{t('appAccess.agentHint', 'An agent such as Claude Code connects to this assistant as an MCP server. Choose what it may do:')}</Text>
                <View style={st.chips}>
                  {Object.keys(SCOPE_LABELS).map(sc => {
                    const on = form.scopes.includes(sc);
                    return (
                      <Pressable key={sc} onPress={() => setForm(f => ({ ...f, scopes: on ? f.scopes.filter(x => x !== sc) : [...f.scopes, sc] }))} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                        style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? `${c.accent}18` : 'transparent' }]}>
                        <Text style={{ color: on ? c.accent : c.textSecondary, fontSize: 12.5 }}>{SCOPE_LABELS[sc](t)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {form.scopes.includes('build') && (
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: c.textSecondary, fontSize: 12.5 }}>{t('appAccess.buildWhere', 'It builds in:')}</Text>
                    <View style={st.chips}>
                      {buildServers.map(sv => {
                        const on = form.server === sv.id;
                        return (
                          <Pressable key={sv.id} onPress={() => setForm(f => ({ ...f, server: sv.id }))} accessibilityRole="radio" accessibilityState={{ checked: on }}
                            style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? `${c.accent}18` : 'transparent' }]}>
                            <Text style={{ color: on ? c.accent : c.textSecondary, fontSize: 12.5 }}>{sv.name}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <Text style={{ color: c.textGhost, fontSize: 12 }}>
                      {buildServers.length
                        ? t('appAccess.buildHint', 'The agent becomes this assistant\'s model there: it organises the Library in folders, writes projects, deploys hosted ones and (if Commands are on) runs commands — as you, with your permissions. Every step shows live in the server\'s Library.')
                        : t('appAccess.buildNone', 'Add this assistant to a server you manage first (the server\'s Settings → Assistants).')}
                    </Text>
                  </View>
                )}
              </View>
            )}
            {field({ value: form.name, onChangeText: (name) => setForm(f => ({ ...f, name })), placeholder: t('appAccess.name', 'Name (e.g. Velora support)') })}
            {form.kind === 'widget' && field({ value: form.origins, onChangeText: (origins) => setForm(f => ({ ...f, origins })), placeholder: t('appAccess.origins', 'Sites it answers: velora.example, www.velora.example'), autoCapitalize: 'none' })}
            <Text style={{ color: c.textSecondary, fontSize: 12.5 }}>{t('appAccess.denyTitle', 'In these conversations it may not use:')}</Text>
            <View style={st.chips}>
              {groups.filter(g => GROUP_LABELS[g]).map(g => {
                const on = form.deny.includes(g);
                return (
                  <Pressable key={g} onPress={() => setForm(f => ({ ...f, deny: on ? f.deny.filter(x => x !== g) : [...f.deny, g] }))} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                    style={[st.chip, { borderColor: on ? c.danger : c.border, backgroundColor: on ? `${c.danger}18` : 'transparent' }]}>
                    <Text style={{ color: on ? c.danger : c.textSecondary, fontSize: 12.5 }}>{GROUP_LABELS[g](t)}</Text>
                  </Pressable>
                );
              })}
            </View>
            {form.kind !== 'agent' && <Segmented options={['assistant', 'human']} value={form.handoff} onChange={(handoff) => setForm(f => ({ ...f, handoff }))}
              format={(v) => (v === 'assistant' ? t('appAccess.handoff.assistant', 'Assistant answers') : t('appAccess.handoff.human', 'People answer first'))} />}
            {form.kind !== 'agent' && servers.length > 0 && (
              <View style={{ gap: 6 }}>
                <Text style={{ color: c.textSecondary, fontSize: 12.5 }}>{t('appAccess.whereTitle', 'Its conversations appear in:')}</Text>
                <View style={st.chips}>
                  {[{ id: null, name: t('appAccess.whereMine', 'Your rooms') }, ...servers].map(sv => {
                    const on = (form.server || null) === (sv.id || null);
                    return (
                      <Pressable key={sv.id || 'mine'} onPress={() => setForm(f => ({ ...f, server: sv.id || null, space: null }))} accessibilityRole="radio" accessibilityState={{ checked: on }}
                        style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? `${c.accent}18` : 'transparent' }]}>
                        <Text style={{ color: on ? c.accent : c.textSecondary, fontSize: 12.5 }}>{sv.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {!!form.server && (servers.find(x => x.id === form.server)?.spaces || []).length > 0 && (
                  <View style={st.chips}>
                    {[{ id: null, name: t('appAccess.noSpace', 'No space') }, ...(servers.find(x => x.id === form.server)?.spaces || [])].map(sp => {
                      const on = (form.space || null) === (sp.id || null);
                      return (
                        <Pressable key={sp.id || 'none'} onPress={() => setForm(f => ({ ...f, space: sp.id || null }))} accessibilityRole="radio" accessibilityState={{ checked: on }}
                          style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? `${c.accent}18` : 'transparent' }]}>
                          <Text style={{ color: on ? c.accent : c.textSecondary, fontSize: 12.5 }}># {sp.name}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
                {!!form.server && <Text style={{ color: c.textGhost, fontSize: 12 }}>{t('appAccess.whereHint', 'Each visitor gets a room there — a ticket — that the server\'s people with access to the space see. The assistant must be one of the server\'s.')}</Text>}
              </View>
            )}
            <View style={st.rowEnd}>
              <Pressable onPress={() => setForm(null)} style={st.btn}><Text style={{ color: c.textSecondary }}>{t('common.cancel', 'Cancel')}</Text></Pressable>
              <Pressable disabled={busy} style={[st.btn, { backgroundColor: c.accent }]} accessibilityRole="button"
                onPress={async () => {
                  const building = form.kind === 'agent' && form.scopes.includes('build');
                  if (building && !buildServers.some(x => x.id === form.server)) { notify({ kind: 'error', icon: 'alert-triangle', text: t('appAccess.buildPick', 'Pick the server it builds in.') }); return; }
                  const r = await run(() => makeKey({ assistant: assistant.id, kind: form.kind, name: form.name, origins: originsFrom(form.origins), deny: form.deny, handoff: form.handoff, ...(form.kind === 'agent' ? { scopes: form.scopes } : {}), ...((form.kind !== 'agent' || building) && form.server ? { server: form.server, space: building ? null : form.space || null } : {}) }));
                  if (r?.key) { setShown({ key: r.key, kind: r.kind, name: r.name }); setForm(null); }
                }}>
                <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('appAccess.create', 'Create key')}</Text>
              </Pressable>
            </View>
          </View>
        )}
        {!!shown && (
          <View style={[st.pad, { gap: 8, backgroundColor: `${c.accent}12` }]}>
            <Text style={{ color: c.textPrimary, fontWeight: '700' }}>{t('appAccess.once', 'Copy it now — it is shown only once.')}</Text>
            {[[shown.key, t('appAccess.copyKey', 'Copy the key')],
              ...(shown.kind === 'tool' ? [] : [[shown.kind === 'widget' ? widgetSnippet(host.url, shown.key, assistant.name) : shown.kind === 'agent' ? mcpSnippet(host.url, shown.key, assistant.name) : apiExample(host.url, shown.key),
                shown.kind === 'widget' ? t('appAccess.copySnippet', 'Copy the code for your page') : shown.kind === 'agent' ? t('appAccess.copyMcp', 'Copy the Claude Code command and MCP config') : t('appAccess.copyExample', 'Copy an example request')]]),
              // Round 136: claude.ai's custom connectors take an address, not a header.
              ...(shown.kind === 'agent' ? [[connectorUrl(host.url, shown.key), t('appAccess.copyConnector', 'Copy the connector address (claude.ai → Settings → Connectors → Add custom connector) — it holds the key')]] : [])].map(([text, label]) => (
              <Pressable key={label} onPress={() => copy(text)} style={[st.code, { borderColor: c.border }]} accessibilityRole="button" accessibilityLabel={label}>
                <Text style={{ color: c.textPrimary, fontFamily: 'monospace', fontSize: 11.5 }} numberOfLines={4}>{text}</Text>
                <Text style={{ color: c.accent, fontWeight: '700', marginTop: 4 }}>{label}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setShown(null)}><Text style={{ color: c.textSecondary }}>{t('common.done', 'Done')}</Text></Pressable>
          </View>
        )}
      </Card>

      <SectionHeader title={t('appAccess.toolsTitle', 'The app\'s own tools')} hint={t('appAccess.toolsHint', 'Actions on your app\'s server the assistant may call — "search our products", "find an order". The host calls the address with the arguments, signed with the tool\'s secret.')} />
      <Card>
        {tools.map(x => (
          <View key={x.name} style={[st.line, { borderColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.textPrimary, fontWeight: '700' }}>{x.name}</Text>
              <Text style={{ color: c.textSecondary, fontSize: 12 }} numberOfLines={2}>{x.description} · {x.url}</Text>
            </View>
            <Pressable onPress={() => run(() => deleteAppTool(host.id, assistant.id, x.name), t('appAccess.toolRemoved', 'Tool removed'))} hitSlop={8}>
              <Text style={{ color: c.danger, fontWeight: '700' }}>{t('appAccess.remove', 'Remove')}</Text>
            </Pressable>
          </View>
        ))}
        {!tool ? (
          <Pressable onPress={() => setTool({ name: '', description: '', url: '', parameters: '{ "type": "object", "properties": { "query": { "type": "string" } } }' })} style={st.pad}>
            <Text style={{ color: c.accent, fontWeight: '700' }}>+ {t('appAccess.newTool', 'Add a tool')}</Text>
          </Pressable>
        ) : (
          <View style={[st.pad, { gap: 8 }]}>
            {field({ value: tool.name, onChangeText: (name) => setTool(v => ({ ...v, name })), placeholder: t('appAccess.toolName', 'Name: search_products'), autoCapitalize: 'none' })}
            {field({ value: tool.description, onChangeText: (description) => setTool(v => ({ ...v, description })), placeholder: t('appAccess.toolDescription', 'What it does, for the assistant'), multiline: true })}
            {field({ value: tool.url, onChangeText: (url) => setTool(v => ({ ...v, url })), placeholder: 'https://api.example.com/vexyline/search', autoCapitalize: 'none', keyboardType: 'url' })}
            {field({ value: tool.parameters, onChangeText: (parameters) => setTool(v => ({ ...v, parameters })), multiline: true, autoCapitalize: 'none', style: { fontFamily: 'monospace', fontSize: 12, minHeight: 70 } })}
            <View style={st.rowEnd}>
              <Pressable onPress={() => setTool(null)} style={st.btn}><Text style={{ color: c.textSecondary }}>{t('common.cancel', 'Cancel')}</Text></Pressable>
              <Pressable disabled={busy} style={[st.btn, { backgroundColor: c.accent }]}
                onPress={async () => {
                  let parameters;
                  try { parameters = JSON.parse(tool.parameters); } catch { notify({ kind: 'error', icon: 'alert-triangle', text: t('appAccess.badJson', 'The parameters are not valid JSON') }); return; }
                  const r = await run(() => saveAppTool(host.id, { assistant: assistant.id, name: tool.name, description: tool.description, url: tool.url.trim(), parameters }));
                  if (r) { setTool(null); if (r.secret) setShown({ key: r.secret, kind: 'tool' }); }
                }}>
                <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('appAccess.saveTool', 'Save tool')}</Text>
              </Pressable>
            </View>
          </View>
        )}
      </Card>
      <Footnote>{t('appAccess.footnote', 'Keys are kept on the host as fingerprints only. A revoked key stops at once.')}</Footnote>
    </View>
  );
}

const st = StyleSheet.create({
  pad: { padding: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  rowEnd: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  btn: { paddingHorizontal: 14, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  code: { borderWidth: 1, borderRadius: 10, padding: 10 },
});
