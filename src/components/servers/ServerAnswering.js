/**
 * HOW AN ASSISTANT ANSWERS IN A SERVER (round 39 S5) — the server part of the
 * assistant editor (its Model tab, opened from the server), and the whole
 * editor for someone who manages the server's assistants but does not own
 * this one.
 *
 *   Answers with   its owner's own settings (their phone, or their host)
 *                  · one of the SERVER's providers (and a model)
 *                  · the server's routing (fallbacks)
 *   Instructions   for this server (else its owner's)
 *   Members' own provider   members may ask it with THEIR provider — then it
 *                  answers on their phone with these instructions
 *   Secrets, MCP   which of the server's it may use (by name)
 *   Public         anyone on this host may find it and talk to it outside the
 *                  server — answered with the server's providers
 *   Budget         tokens per day, the server's
 *
 * Spending the server's money or data (providers, secrets, MCP, public,
 * budget) needs MANAGE_ASSISTANTS; the owner alone changes instructions and
 * whether members may bring their own.
 */
import ServerRouteBoard from '../routing/ServerRouteBoard';
import { ROUTE_ROLES } from '../../features/servers/roleRoutes';
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { SectionHeader, Card, Row, Segmented, Footnote, Toggle } from '../settings/SettingsPrimitives';
import { assistantSettings, setAssistantSettings, listProviders, listMcp, getRouting, bringConnection } from '../../services/server/serverAi';
import { useSelector } from 'react-redux';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import ActionSheet from '../ui/ActionSheet';
import { bringHint } from '../../features/settings/bringHint';
import { getPreset, isSearchKind } from '../../services/llm/types';
import { listKeys } from '../../services/server/hostRuns';
import { can } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';

const EMPTY = [];

function Chips({ c, all, picked, onToggle, disabled }) {
  if (!all.length) return null;
  return (
    <View style={st.chips}>
      {all.map(x => {
        const on = picked.includes(x.id);
        return (
          <Pressable key={x.id} disabled={disabled} onPress={() => onToggle(x.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
            style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent', opacity: disabled ? 0.6 : 1 }]}>
            <Text style={{ color: on ? c.accent : c.textSecondary, fontWeight: '600', fontSize: 13 }}>{x.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Saved with the editor's ✓ too (round 52): `ref.current.saveIfChanged()`. */
function ServerAnswering({ server, assistantId, isOwner = false, theme, t, commands = null }, ref) {
  const c = theme.colors;
  const manage = !!server && can(server, 'MANAGE_ASSISTANTS');
  const [s, setS] = useState(null);
  const [providers, setProviders] = useState(EMPTY);
  const [mcp, setMcp] = useState(EMPTY);
  const [secrets, setSecrets] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [serverRouting, setServerRouting] = useState(null);
  const loaded = useRef(null);
  const saveRef = useRef(null);
  useImperativeHandle(ref, () => ({ saveIfChanged: () => saveRef.current?.() }), []);
  const navigation = useNavigation();
  const mine = useSelector(st => st.connections?.connections || EMPTY);
  const [bring, setBring] = useState(false);
  // The provider editor is a Settings screen: offered where this sits in Settings (not in the assistant editor over the tabs).
  const canAddHere = !!navigation?.getState?.()?.routeNames?.includes('ConnectionEditor');
  // Back from adding one (round 49): the server's providers again, so the new one can be picked.
  useFocusEffect(useCallback(() => { if (server) listProviders(server).then(setProviders).catch(() => {}); }, [server]));
  const bringOne = (x) => {
    setBring(false); setError(null);
    bringConnection(server, x).then(() => listProviders(server).then(setProviders))
      .then(() => notify({ kind: 'ok', icon: 'check', text: t('serverAi.brought', '{{name}} added to {{server}}', { name: x.label || x.kind, server: server.name }) }))
      .catch(e => setError(serverText(e) || e?.message));
  };
  useEffect(() => {
    if (!server) return;
    assistantSettings(server, assistantId).then((x) => {
      const v = { ...x, secrets: x?.secrets || [], mcp: x?.mcp || [], machines: x?.machines || [] };
      loaded.current = JSON.stringify(v);
      setS(v);
    }).catch(e => setError(serverText(e)));
    listProviders(server).then(setProviders).catch(() => {});
    listMcp(server).then(setMcp).catch(() => {});
    getRouting(server).then(setServerRouting).catch(() => {});
    if (manage) listKeys(server.instanceId, server.id).then(k => setSecrets(k.map(x => x.name))).catch(() => {});
  }, [server, assistantId, manage]);
  if (!server) return null;
  if (!s) return <View style={{ padding: 24 }}>{error ? <Text style={{ color: c.danger }}>{error}</Text> : <ActivityIndicator color={c.accent} />}</View>;

  // Round 41 P4: the server's routing (its defaults), or the assistant's OWN
  // order — picked like Routing: who answers, who answers if that fails.
  // (A round-39 single provider shows as its own order of one.)
  // Round 56: two choices — the SERVER's models (its own list; empty = the server's default from
  // Routing) or its owner's settings. Its list is its fallback order: #1 answers, the next when that fails.
  const mode = !s.served ? 'owner' : 'own';
  // Its own routing may cover every job (round 43 M1): { chat, vision, …, machine }.
  const ownRules = s.served === 'own' && s.route && !Array.isArray(s.route) ? s.route : null;
  const rawRoute = ownRules ? (ownRules.chat || []) : s.route;
  const route = s.served === 'own' ? (rawRoute || []) : (s.served && s.served !== 'route' ? [{ provider: s.served, model: s.model || '' }] : []);
  const roles = Object.fromEntries(Object.entries(ownRules || {}).filter(([k]) => k !== 'chat' && k !== 'byTask'));
  // Pick the model by task (round 53): a light turn on its lightest model, a heavy one on its strongest.
  const byTask = ownRules?.byTask === true;
  const pack = (chat, rs = roles, bt = byTask) => (Object.keys(rs).length || bt ? { chat, ...rs, ...(bt ? { byTask: true } : {}) } : chat);
  const set = (patch) => setS(cur => ({ ...cur, ...patch }));
  const toggle = (k) => (id) => set({ [k]: (s[k] || []).includes(id) ? s[k].filter(x => x !== id) : [...(s[k] || []), id] });
  const save = async () => {
    setBusy(true); setError(null);
    const out = { instructions: s.instructions || '', ownProvider: !!s.ownProvider };
    if (manage) Object.assign(out, mode === 'own'
      // No models of its own: the server's default (Routing → Chat).
      ? (route.length || Object.keys(roles).length ? { served: 'own', route: pack(route), model: null } : { served: 'route', model: null })
      : { served: null, model: null },
    // Round 57: Commands off in its Permissions → no machine on the server either.
    { secrets: s.secrets, mcp: s.mcp, machines: commands === false ? [] : (s.machines || []), public: !!s.public, dailyTokens: Number(s.dailyTokens) || 0 });
    try {
      const next = { ...s, ...(await setAssistantSettings(server, assistantId, out)) };
      loaded.current = JSON.stringify(next);
      setS(next);
      notify({ kind: 'ok', icon: 'check', text: t('serverAi.saved', 'Saved for {{server}}', { server: server.name }) });
    } catch (e) { setError(serverText(e)); throw e; } finally { setBusy(false); }
  };
  saveRef.current = async () => { if (s && (loaded.current !== JSON.stringify(s) || (commands === false && (s.machines || []).length))) await save(); };
  const ai = providers.filter(p => !p.search);
  const setRole = (role, steps) => {
    const nextRoles = { ...roles };
    if (steps.length) nextRoles[role] = steps; else delete nextRoles[role];
    set({ served: 'own', route: pack(route, nextRoles), model: null });
  };

  return (
    <View>
      <SectionHeader title={t('serverAi.inServer', 'In {{server}}', { server: server.name })} hint={manage ? null : t('serverAi.ownerOnly', 'The server\'s providers, secrets and tools are set by those who manage its assistants')} />
      <Card>
        <Segmented value={mode}
          options={['own', 'owner']}
          format={(v) => ({ owner: isOwner ? t('serverAi.mine', 'My settings') : t('serverAi.owners', 'Its owner\'s'), own: t('serverAi.serverModels', 'Server\'s models') }[v])}
          onChange={(v) => { if (manage) set(v === 'owner' ? { served: null } : { served: route.length ? 'own' : 'route', route }); }} />
        <Text style={[st.hint, { color: c.textGhost }]}>
          {mode === 'owner' ? t('serverAi.ownerHint', 'It answers with its owner\'s model — on their phone, or on their host.')
            : t('serverAi.modelsHint', 'Models of the server, on the host, with the server\'s keys. #1 answers; each next one answers when the one before fails. None chosen: the server\'s default (Routing → Chat).')}
        </Text>
        {mode === 'own' && (<>
          {/* Round 138 ("the server assistant routing is looking inconsistent … it should look the same as
              on the device"): its chat order is drawn by the same board as every Routing — #1 answers, the
              next when it fails; "Default" follows the server's Routing → Chat. */}
          <ServerRouteBoard jobs={['chat']} rules={{ chat: route }} providers={providers} editable={manage && ai.length > 0}
            inherit={serverRouting || {}} t={t}
            onChange={(_job, steps) => set(steps.length || Object.keys(roles).length ? { served: 'own', route: pack(steps), model: null } : { served: 'route', route: [], model: null })} />
          {route.length > 1 && (
            <Row icon="shuffle" label={t('serverAi.byTask', 'Pick the model by task')}
              value={t('serverAi.byTaskHint', 'Short or simple turns go to its lightest model, long writing and analysis to its strongest; a light model can hand a harder turn to a stronger one')}
              right={<Toggle value={byTask} disabled={!manage} onValueChange={v => set({ served: 'own', route: pack(route, roles, v), model: null })} />} />
          )}
          {!ai.length && <Text style={[st.hint, { color: c.textGhost }]}>{t('serverAi.noProviders', 'Add a provider first (Providers)')}</Text>}
        </>)}
      </Card>
      {/* Round 133: its own order for every job the host does — drawn like every Routing (RouteBoard). */}
      {mode === 'own' && (
        <View style={{ marginTop: 4 }}>
          <SectionHeader title={t('assistant.routing.title', 'Routing')} hint={t('serverAi.assistantRoutingHint', 'Who does each job for it here. "Default" follows {{server}}\'s Routing; its own order is tried from the top.', { server: server.name })} />
          <ServerRouteBoard jobs={ROUTE_ROLES} rules={roles} providers={providers} editable={manage} inherit={serverRouting || {}} t={t} onChange={setRole} />
        </View>
      )}
      {mode === 'own' && manage && (
      <Card>
          {/* More providers for its jobs (round 49 — one that sees images, say), added right here. */}
          {manage && (<>
            <Row icon="smartphone" iconColor={c.accent} label={t('serverAi.addFromPhone', 'Add one of this phone\'s providers')}
              value={t('serverAi.bringProviderHint', 'One of your providers, its key sealed to the host')} onPress={() => setBring(true)} />
            {canAddHere && <Row icon="plus" iconColor={c.accent} label={t('serverAi.addProvider', 'Add a new provider to {{server}}', { server: server.name })}
              value={t('settings.providers.addHint', 'API key, or your own base URL')} onPress={() => navigation.navigate('ConnectionEditor', { serverId: server.id, serverProvider: null })} />}
          </>)}
      </Card>
      )}

      <SectionHeader title={t('serverAi.instructions', 'Instructions here')} hint={t('serverAi.instructionsHint', 'Empty: its owner\'s instructions')} />
      <Card>
        <TextInput value={s.instructions || ''} onChangeText={v => set({ instructions: v })} editable={manage || isOwner} multiline
          placeholder={t('serverAi.instructionsPh', 'How it should help in this server…')} placeholderTextColor={c.textGhost}
          style={[st.input, st.long, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
      </Card>

      <SectionHeader title={t('serverAi.access', 'Who may use it, and how')} />
      <Card>
        <Row icon="user" label={t('serverAi.ownProvider', 'Members may use their own provider')}
          value={t('serverAi.ownProviderHint', 'Then it answers on their phone, with their key — and these instructions are shared with them')}
          right={<Toggle value={!!s.ownProvider} disabled={!manage && !isOwner} onValueChange={v => set({ ownProvider: v })} />} />
        <Row icon="globe" label={t('serverAi.public', 'Public')}
          value={mode === 'owner' ? t('serverAi.publicNeeds', 'Needs a provider or the routing of the server') : t('serverAi.publicHint', 'Anyone on this host may find it and talk to it — the server pays')}
          right={<Toggle value={!!s.public} disabled={!manage || mode === 'owner'} onValueChange={v => set({ public: v })} />} />
      </Card>

      {manage && (<>
        <SectionHeader title={t('serverAi.mayUse', 'What it may use')} />
        <Card>
          <Text style={[st.hint, { color: c.textSecondary }]}>{t('settings.nav.mcp', 'MCP servers')}</Text>
          <Chips c={c} all={mcp.map(m => ({ id: m.id, label: m.name }))} picked={s.mcp} onToggle={toggle('mcp')} />
          {!mcp.length && <Text style={[st.hint, { color: c.textGhost }]}>{t('serverAi.noMcp', 'None yet — Settings → MCP servers of this server')}</Text>}
          {/* Machines it may use (round 45 R1) — the server's, chosen here like on the phone; not routing. */}
          <Text style={[st.hint, { color: c.textSecondary }]}>{t('serverAi.machines', 'Machines')}</Text>
          {commands === false
            ? <Text style={[st.hint, { color: c.textGhost }]}>{t('serverAi.machinesNeedCommands', 'Turn on Commands in its Permissions to give it a machine here.')}</Text>
            : <Chips c={c} all={providers.filter(p => p.kind === 'runner').map(p => ({ id: p.id, label: p.name }))} picked={s.machines || []} onToggle={toggle('machines')} />}
          {!providers.some(p => p.kind === 'runner') && <Text style={[st.hint, { color: c.textGhost }]}>{t('serverAi.noMachines', 'None yet — add one in Providers → Machines')}</Text>}
          <Text style={[st.hint, { color: c.textSecondary }]}>{t('serverAi.secrets', 'Secrets')}</Text>
          <Chips c={c} all={secrets.map(n => ({ id: n, label: n }))} picked={s.secrets} onToggle={toggle('secrets')} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
            <Text style={{ flex: 1, color: c.textPrimary, fontSize: 14 }}>{t('serverAi.budget', 'Tokens per day (0: no limit)')}</Text>
            <TextInput value={String(s.dailyTokens ?? 0)} onChangeText={v => set({ dailyTokens: v.replace(/\D/g, '') })} keyboardType="number-pad"
              style={[st.input, { width: 110, color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
          </View>
        </Card>
      </>)}

      {!!error && <Text style={{ color: c.danger, fontSize: 12.5, paddingHorizontal: 20 }}>{error}</Text>}
      <Pressable onPress={() => save().catch(() => {})} disabled={busy} accessibilityRole="button" style={[st.save, { backgroundColor: c.accent, opacity: busy ? 0.5 : 1 }]}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{t('serverAi.saveHere', 'Save for {{server}}', { server: server.name })}</Text>}
      </Pressable>
      <ActionSheet visible={bring} onClose={() => setBring(false)} title={t('hostKeys.bring', 'From this phone')}
        actions={mine.filter(x => x.kind !== 'local' && x.kind !== 'runner' && !isSearchKind(x.kind)).map(x => ({
          id: x.id, icon: 'cpu', label: x.label || getPreset(x.kind)?.label || x.kind,
          hint: bringHint(x, getPreset(x.kind)?.label), run: () => bringOne(x),
        }))} />

      <Footnote>{t('serverAi.answeringNote', 'Keys never leave the host: the assistant uses the server\'s secrets by name, and members never see them. What it writes is text in the room; tools run only through the MCP servers chosen here.')}</Footnote>
    </View>
  );
}

export default forwardRef(ServerAnswering);

const st = StyleSheet.create({
  hint: { fontSize: 12.5, paddingHorizontal: 12, paddingVertical: 8 },
  input: { height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  long: { height: 120, textAlignVertical: 'top', paddingTop: 10, margin: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, height: 32, alignItems: 'center', justifyContent: 'center' },
  save: { marginHorizontal: 16, marginTop: 16, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
