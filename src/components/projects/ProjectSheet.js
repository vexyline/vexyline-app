/**
 * A HOSTED PROJECT'S SHEET (round 64; its own file since round 96 — "Projects on the web should
 * disappear completely … just open right away the bottom sheet with all info"). Its state and address,
 * Deploy / Stop, the log, variables (sealed on the host), data, domains, size, Delete.
 */
import React, { useEffect, useState, useRef } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import ConfirmDialogService from '../ui/ConfirmDialogService';
import { Toggle } from '../settings/SettingsPrimitives';
import { notify } from '../../ui/notifyStore';
import * as P from '../../services/server/projects';
import { stepSize, gbText, cloudMachines } from '../../services/machines/cloudMachines';
import { serverText } from '../../services/server/protocol';

import { openWeb } from '../../utils/safeLink';
import { celebrate } from '../ui/Celebrate';
export const stateColor = (c, s) => ({ running: c.success || '#30a46c', deploying: c.accent, failed: c.danger }[s] || c.textGhost);

export function ProjectSheet({ p, c, t, busy, instanceId, appsDomain, compute, onClose, onDeploy, onStop, onCancel, onDelete, onOpenInApp, onNewMachine, reload, run }) {
  const [log, setLog] = useState(null);
  const [varName, setVarName] = useState('');
  const [varValue, setVarValue] = useState('');
  const [domain, setDomain] = useState('');
  const [records, setRecords] = useState(null);     // { domain, records } after adding one
  const [handle, setHandle] = useState(null);       // the address name being edited (null: not editing)
  const address = P.addressOf(p);
  const input = [st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }];

  const showLog = async () => {
    setLog('…');
    try { const r = await P.logs(instanceId, p.id); setLog([r.error, r.text].filter(Boolean).join('\n\n') || t('projects.logEmpty', '(nothing written yet)')); }
    catch (e) { setLog(serverText(e)); }
  };
  const saveVar = () => {
    if (!P.varNameOk(varName) || !varValue) return;
    run(`var:${p.id}`, async () => { await P.setVars(instanceId, p.id, { [varName]: varValue }); setVarName(''); setVarValue(''); }, t('projects.varSaved', 'Saved, sealed on the host — Deploy again to use it'));
  };
  const dropVar = (n) => run(`var:${p.id}`, () => P.setVars(instanceId, p.id, { [n]: null }), t('projects.varRemoved', 'Removed'));
  // Round 95: a pasted list (or a .env file) — every NAME=value at once, sealed on the host.
  const [paste, setPaste] = useState(null);           // the pasted text (null: closed)
  const saveMany = (text) => {
    const { vars, skipped } = P.parseEnv(text);
    const names = Object.keys(vars).filter(k => vars[k] !== '');
    if (!names.length) { notify({ kind: 'error', icon: 'alert-triangle', text: t('projects.pasteNone', 'No NAME=value lines found.') }); return; }
    const some = Object.fromEntries(names.map(k => [k, vars[k]]));
    run(`var:${p.id}`, async () => { await P.setVars(instanceId, p.id, some); setPaste(null); },
      [t('projects.pasteSaved', '{{n}} variable(s) saved, sealed on the host — Deploy again to use them', { n: names.length }),
        skipped.length ? t('projects.pasteSkipped', 'Lines not understood: {{lines}}', { lines: skipped.slice(0, 8).join(', ') }) : null].filter(Boolean).join(' · '));
  };
  const fromFile = async () => {
    try {
      const DP = require('expo-document-picker');   // eslint-disable-line global-require
      const r = await DP.getDocumentAsync({ type: ['text/plain', 'application/octet-stream', '*/*'], copyToCacheDirectory: true, multiple: false });
      if (r.canceled || !r.assets?.[0]) return;
      const { File } = require('expo-file-system');   // eslint-disable-line global-require
      const f = new File(r.assets[0].uri);
      if ((f.size || 0) > 256 * 1024) { notify({ kind: 'error', icon: 'alert-triangle', text: t('projects.envTooBig', 'That file is too large for a .env.') }); return; }
      saveMany(await f.text());
    } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || String(e?.message || e) }); }
  };
  // Round 95: its data — its volumes, downloaded or brought in (from this project or another).
  const [data, setData] = useState(null);
  useEffect(() => { let live = true; P.dataInfo(instanceId, p.id).then(d => live && setData(d)).catch(() => live && setData(false)); return () => { live = false; }; }, [instanceId, p.id, p.deployedAt]);
  const download = () => run(`data:${p.id}`, async () => {
    const uri = await P.downloadData(instanceId, p.id, p.slug || p.name);
    const { saveFileExport } = require('../../services/workspace/transfer');   // eslint-disable-line global-require
    await saveFileExport(uri, uri.split('/').pop(), 'application/gzip');
  });
  const bringIn = () => ConfirmDialogService.show({
    title: t('projects.dataInTitle', 'Bring data into "{{name}}"?', { name: p.name }),
    message: t('projects.dataInBody', 'Pick a data archive downloaded from a project. Each of its folders replaces the volume of the same name here — what is in those volumes now is replaced. The project stops for it and starts again.'),
    confirmLabel: t('projects.dataInPick', 'Choose the archive'),
    onConfirm: async () => {
      const DP = require('expo-document-picker');   // eslint-disable-line global-require
      const r = await DP.getDocumentAsync({ type: ['application/gzip', 'application/x-gzip', 'application/x-tar', '*/*'], copyToCacheDirectory: true, multiple: false }).catch(() => null);
      if (!r || r.canceled || !r.assets?.[0]) return;
      const res = await run(`data:${p.id}`, () => P.importData(instanceId, p.id, r.assets[0].uri));
      if (res) {
        notify({ kind: 'ok', icon: 'check', text: [
          res.replaced?.length ? t('projects.dataInDone', 'Brought in: {{v}}', { v: res.replaced.join(', ') }) : t('projects.dataInNothing', 'Nothing matched this project\'s volumes.'),
          res.skipped?.length ? t('projects.dataInSkipped', 'Not here: {{v}}', { v: res.skipped.join(', ') }) : null].filter(Boolean).join(' · ') });
      }
    },
  });
  const addDomain = () => {
    const d = domain.trim().toLowerCase();
    if (!d) return;
    run(`dom:${p.id}`, async () => { const r = await P.addDomain(instanceId, p.id, d); setRecords(r); setDomain(''); });
  };
  const verify = (d) => run(`dom:${p.id}`, async () => {
    const r = await P.verifyDomain(instanceId, p.id, d);
    notify(r.verified ? { kind: 'ok', icon: 'check', text: t('projects.domainOk', '{{d}} is yours — it answers in a few minutes', { d }) }
      : { kind: 'error', icon: 'clock', text: t('projects.domainWait', 'Not seen yet — DNS can take up to an hour. Try again later.') });
    if (r.verified) setRecords(null);
  });
  const handleWords = { length: t('projects.handleLength', '3 to 40 characters.'), chars: t('projects.handleChars', 'Lower-case letters, digits and single dashes.') };
  const hp = handle != null ? P.handleProblem(handle) : null;
  const saveHandle = () => {
    if (hp || handle === p.slug) { if (!hp) setHandle(null); return; }
    run(`slug:${p.id}`, async () => { await P.setProject(instanceId, p.id, { slug: handle.trim().toLowerCase() }); setHandle(null); }, t('projects.handleSaved', 'New address saved — the old one stops answering'));
  };
  const setLive = (on) => run(`ws:${p.id}`, () => P.setProject(instanceId, p.id, { websockets: on }),
    on ? t('projects.wsOn', 'Live connections on') : t('projects.wsOff', 'Live connections off'));
  // Its size (round 78): processor and memory, in steps, within the plan's pool; counts from the next deploy.
  const resize = (key, dir) => {
    const next = stepSize({ cpuPct: p.cpuPct, memMb: p.memMb }, key, dir, compute?.pool?.[key]);
    if (next[key] === p[key]) return;
    run(`size:${p.id}`, () => P.setProject(instanceId, p.id, { cpuPct: next.cpuPct, memMb: next.memMb }), t('projects.sizeSaved', 'Saved — the new size counts from the next Deploy'));
  };
  const copy = (text) => { Clipboard.setStringAsync(text); notify({ kind: 'ok', icon: 'copy', text: t('common.copied', 'Copied') }); };
  // Round 113 — "you still cannot host apps just inside machines?": where it runs — containers of its
  // own, or one of your Cloud machines (it starts by its command there, on $PORT).
  const [machines, setMachines] = useState(null);
  const [cloud, setCloud] = useState(false);   // machines offered here (Vexyline Cloud)
  useEffect(() => {
    let live = true;
    Promise.resolve().then(() => cloudMachines(instanceId)).then(r => { if (live) { setCloud(!!r?.enabled); setMachines(r?.enabled ? (r.machines || []) : []); } }).catch(() => { if (live) setMachines([]); });
    return () => { live = false; };
  }, [instanceId]);
  // Round 116 ("make hosting available only through the machine… more consistent, intuitive and
  // straightforward"): on Vexyline Cloud a project runs in one of your machines. Containers of its own
  // stay only for a project already running that way (until you move it) and on hosts without machines.
  // Round 139: deployed and answering — a short burst of confetti (once; never with reduce motion).
  const lastState = useRef(p.state);
  useEffect(() => {
    if (lastState.current === 'deploying' && p.state === 'running') celebrate();
    lastState.current = p.state;
  }, [p.state]);
  const choices = P.whereChoices(machines || [], p, t('projects.whereOwnNow', 'Its own containers (as now)'));
  const needsMachine = cloud && !p.machine && !choices.some(x => x.id === null);
  const place = (machine) => {
    if ((p.machine || null) === machine) return;
    run(`where:${p.id}`, () => P.setProject(instanceId, p.id, { machine }), t('projects.whereSaved', 'Saved — Deploy to start it there'));
  };

  return (
    <BottomSheet visible onClose={onClose} snapTo={0.85} eager avoidKeyboard>
      <ScrollView contentContainerStyle={st.pad} keyboardShouldPersistTaps="handled">
        <View style={st.head}>
          <View style={[st.dot, { backgroundColor: stateColor(c, p.state) }]} />
          <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{p.name}</Text>
        </View>
        <Text style={[st.sub, { color: c.textSecondary }]}>{P.stateWords(p, t)}{p.deployedAt ? ` · ${new Date(p.deployedAt).toLocaleString()}` : ''}</Text>
        {p.error ? <Text style={[st.err, { color: c.danger }]}>{p.error}</Text> : null}
        {/* Round 137: what the deploy is doing now, and how long — never just a spinner. */}
        {P.deployLine(p, t) ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
            <ActivityIndicator size="small" color={c.accent} />
            <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13 }}>{P.deployLine(p, t)}</Text>
          </View>
        ) : null}

        {address ? (
          <View style={[st.addr, { borderColor: c.border }]}>
            <Feather name="link" size={14} color={c.textSecondary} />
            <Text style={[st.addrText, { color: c.textPrimary }]} numberOfLines={1}>{address.replace(/^https:\/\//, '')}</Text>
            <Pressable onPress={() => copy(address)} hitSlop={8} accessibilityLabel={t('common.copy', 'Copy')}><Feather name="copy" size={16} color={c.textSecondary} /></Pressable>
            <Pressable onPress={() => openWeb(address)} hitSlop={8} accessibilityLabel={t('projects.openBrowser', 'Open in the browser')}><Feather name="external-link" size={16} color={c.textSecondary} /></Pressable>
          </View>
        ) : null}

        {appsDomain ? (handle == null ? (
          <Pressable onPress={() => setHandle(p.slug)} style={st.handleRow} accessibilityRole="button">
            <Text style={[st.note, { color: c.textSecondary, marginTop: 0 }]}>{t('projects.handleChange', 'Change the address name')}</Text>
            <Feather name="edit-2" size={13} color={c.textSecondary} />
          </Pressable>
        ) : (
          <View style={{ marginTop: 8 }}>
            <View style={st.varRow}>
              <TextInput value={handle} onChangeText={v => setHandle(v.replace(/\s/g, '').toLowerCase())} autoCapitalize="none" autoCorrect={false} maxLength={40}
                placeholder={t('projects.handlePlaceholder', 'my-shop')} placeholderTextColor={c.textGhost} style={[...input, { flex: 1 }]} onSubmitEditing={saveHandle} accessibilityLabel={t('projects.handleLabel', 'Address name')} />
              <Text style={{ color: c.textSecondary }}>.{appsDomain}</Text>
            </View>
            <Text style={[st.note, { color: hp ? c.danger : c.textGhost }]}>{hp ? handleWords[hp] : t('projects.handleHint', 'Your project answers at this name. The old one stops answering at once.')}</Text>
            <View style={st.buttons}>
              <Btn c={c} icon="check" label={t('common.save', 'Save')} onPress={saveHandle} busy={busy === `slug:${p.id}`} primary />
              <Btn c={c} icon="x" label={t('common.cancel', 'Cancel')} onPress={() => setHandle(null)} />
            </View>
          </View>
        )) : null}

        {cloud ? (
          <View style={{ marginTop: 12, gap: 8 }}>
            <Text style={[st.note, { color: c.textSecondary, marginTop: 0, fontWeight: '700' }]}>{t('projects.whereMachine', 'Machine')}</Text>
            {!machines?.length ? (
              <Btn c={c} icon="plus" label={t('projects.newMachine', 'New Cloud machine')} onPress={() => { onClose(); onNewMachine?.(); }} />
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {choices.map(m => {
                const on = (p.machine || null) === m.id;
                return (
                  <Pressable key={m.id || 'own'} onPress={() => place(m.id)} disabled={!!busy} accessibilityRole="button" accessibilityState={{ selected: on }}
                    style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent' }]}>
                    <Feather name={m.id ? 'cpu' : 'box'} size={13} color={on ? c.accent : c.textSecondary} />
                    <Text style={{ fontSize: 13, fontWeight: on ? '700' : '500', color: on ? c.textPrimary : c.textSecondary }} numberOfLines={1}>{m.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[st.note, { color: c.textGhost, marginTop: 0 }]}>{p.machine
              ? t('projects.whereMachineHint2', 'It starts by vexyline.json "start", package.json’s start script, its Dockerfile’s CMD, or index.html as a site, and listens on $PORT (8080).')
              : needsMachine ? t('projects.whereChoose', 'Choose the machine it runs in.')
                : t('projects.whereOwnHint2', 'It runs in containers of its own now. Choose a machine to move it there.')}</Text>
          </View>
        ) : null}

        {p.cpuPct && !p.machine && !needsMachine ? (
          <View style={{ marginTop: 12, gap: 8 }}>
            <Text style={[st.note, { color: c.textSecondary, marginTop: 0, fontWeight: '700' }]}>{t('projects.size', 'Size')}</Text>
            {[['cpuPct', t('machines.pool.cpu', 'Processor'), (n) => t('machines.cores', '{{n}} cores', { n: +(n / 100).toFixed(2) })], ['memMb', t('machines.pool.mem', 'Memory'), gbText]].map(([k, label, fmt]) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }}>{label}</Text>
                <Pressable onPress={() => resize(k, -1)} disabled={!!busy} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('machines.less', 'Less')} style={[st.step, { backgroundColor: c.bgElevated }]}><Feather name="minus" size={15} color={c.textPrimary} /></Pressable>
                <Text style={{ minWidth: 72, textAlign: 'center', fontSize: 14, fontWeight: '800', color: c.textPrimary }}>{fmt(p[k])}</Text>
                <Pressable onPress={() => resize(k, 1)} disabled={!!busy} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('machines.more', 'More')} style={[st.step, { backgroundColor: c.bgElevated }]}><Feather name="plus" size={15} color={c.textPrimary} /></Pressable>
              </View>
            ))}
          </View>
        ) : null}

        <View style={st.buttons}>
          {needsMachine ? null : <Btn c={c} icon="play" label={p.state === 'running' ? t('projects.redeploy', 'Deploy again') : t('projects.deploy', 'Deploy')} onPress={onDeploy} busy={busy === `deploy:${p.id}` || p.state === 'deploying'} primary />}
          {p.state === 'deploying' && onCancel ? <Btn c={c} icon="x" label={t('projects.cancelDeploy', 'Cancel')} onPress={onCancel} busy={busy === `cancel:${p.id}`} /> : null}
          {p.state === 'running' ? <Btn c={c} icon="square" label={t('projects.stop', 'Stop')} onPress={onStop} busy={busy === `stop:${p.id}`} /> : null}
          {address && p.state === 'running' ? <Btn c={c} icon="grid" label={t('projects.openInApp', 'Open in Vexyline')} onPress={onOpenInApp} /> : null}
        </View>

        <View style={[st.varRow, { marginTop: 18 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.textPrimary, fontWeight: '600' }}>{t('projects.ws', 'Live connections (WebSockets)')}</Text>
            <Text style={[st.note, { color: c.textGhost, marginTop: 2 }]}>{t('projects.wsHint', 'For chats, live updates and socket.io. Off unless your app needs it; each project has a limit of open connections, and idle ones close after 10 minutes.')}</Text>
          </View>
          <Toggle value={!!p.websockets} onValueChange={setLive} disabled={busy === `ws:${p.id}`} accessibilityLabel={t('projects.ws', 'Live connections (WebSockets)')} />
        </View>

        <Text style={[st.h, { color: c.textSecondary }]}>{t('projects.log', 'Log')}</Text>
        {log == null
          ? <Pressable onPress={showLog}><Text style={{ color: c.accent }}>{t('projects.showLog', 'Show the latest lines')}</Text></Pressable>
          : <ScrollView horizontal style={[st.log, { backgroundColor: c.bgBase, borderColor: c.border }]}><Text selectable style={[st.logText, { color: c.textSecondary }]}>{log}</Text></ScrollView>}

        <Text style={[st.h, { color: c.textSecondary }]}>{t('projects.vars', 'Variables (its .env)')}</Text>
        {(p.env || []).map(n => (
          <View key={n} style={st.varRow}>
            <Text style={[st.varName, { color: c.textPrimary }]}>{n}</Text>
            <Text style={{ color: c.textGhost }}>••••••</Text>
            <Pressable onPress={() => dropVar(n)} hitSlop={8} accessibilityLabel={t('common.remove', 'Remove')}><Feather name="x" size={16} color={c.textSecondary} /></Pressable>
          </View>
        ))}
        {/* Round 96 ("two inputs in one line and the last overflows the screen"): the name on its own
            line, the value and Save under it — every input within the sheet's width. */}
        <View style={{ gap: 8 }}>
          <TextInput value={varName} onChangeText={v => setVarName(v.replace(/[^A-Za-z0-9_]/g, '').toUpperCase())} placeholder="DB_PASSWORD" placeholderTextColor={c.textGhost} autoCapitalize="characters" autoCorrect={false} style={[...input, { width: '100%', minWidth: 0 }]} accessibilityLabel={t('projects.varName', 'Name')} />
          <View style={st.varAdd}>
            <TextInput value={varValue} onChangeText={setVarValue} placeholder={t('projects.varValue', 'value')} placeholderTextColor={c.textGhost} secureTextEntry autoCapitalize="none" autoCorrect={false} style={[...input, { flex: 1, minWidth: 0 }]} accessibilityLabel={t('projects.varValue', 'value')} />
            <Pressable onPress={saveVar} hitSlop={6} accessibilityLabel={t('common.save', 'Save')} style={[st.step, { backgroundColor: P.varNameOk(varName) && varValue ? c.accent : c.bgElevated }]}><Feather name="check" size={18} color={P.varNameOk(varName) && varValue ? c.bgBase : c.textGhost} /></Pressable>
          </View>
        </View>
        <View style={st.buttons}>
          <Btn c={c} icon="clipboard" label={t('projects.pasteList', 'Paste a list')} onPress={() => setPaste(paste == null ? '' : null)} />
          <Btn c={c} icon="file-text" label={t('projects.fromFile', 'From a .env file')} onPress={fromFile} busy={busy === `var:${p.id}` && paste == null} />
        </View>
        {paste != null ? (
          <View style={{ gap: 8 }}>
            <TextInput value={paste} onChangeText={setPaste} multiline autoCapitalize="none" autoCorrect={false} spellCheck={false} placeholder={'DB_PASSWORD=…\nAPI_URL=https://…'} placeholderTextColor={c.textGhost}
              style={[...input, { height: 140, paddingTop: 10, textAlignVertical: 'top', fontFamily: 'monospace' }]} accessibilityLabel={t('projects.pasteList', 'Paste a list')} />
            <View style={st.buttons}>
              <Btn c={c} icon="check" label={t('projects.pasteSave', 'Save these')} primary onPress={() => saveMany(paste)} busy={busy === `var:${p.id}`} />
              <Btn c={c} icon="x" label={t('common.cancel', 'Cancel')} onPress={() => setPaste(null)} />
            </View>
          </View>
        ) : null}
        <Text style={[st.note, { color: c.textGhost }]}>{t('projects.varsNote2', 'Values go sealed to the host and are never shown again. A value can be replaced or removed. A pasted list: one NAME=value per line; # comments are skipped.')}</Text>

        <Text style={[st.h, { color: c.textSecondary }]}>{t('projects.data', 'Data')}</Text>
        <Text style={[st.note, { color: c.textSecondary }]}>
          {data && data.volumes?.length
            ? t('projects.dataKept', 'Kept in its volumes: {{v}}. Deploying again, stopping and updating the host keep them; only deleting the project removes them.', { v: data.volumes.join(', ') })
            : data && data.deployed ? t('projects.dataNone', 'It keeps no data — its compose file has no volumes. Files written inside containers are lost when they are made again.')
            : t('projects.dataLater', 'After its first Deploy, its volumes (its data) are listed here.')}
        </Text>
        {data?.volumes?.length ? (
          <View style={st.buttons}>
            <Btn c={c} icon="download" label={t('projects.dataDownload', 'Download data')} onPress={download} busy={busy === `data:${p.id}`} />
            <Btn c={c} icon="upload" label={t('projects.dataIn', 'Bring data in')} onPress={bringIn} />
          </View>
        ) : null}

        <Text style={[st.h, { color: c.textSecondary }]}>{t('projects.domains', 'Your domains')}</Text>
        {(p.domains || []).map(d => (
          <View key={d.domain} style={st.varRow}>
            <Feather name={d.verified ? 'check-circle' : 'clock'} size={15} color={d.verified ? (c.success || '#30a46c') : c.textGhost} />
            <Text style={[st.varName, { color: c.textPrimary, flex: 1 }]}>{d.domain}</Text>
            {!d.verified ? <Pressable onPress={() => verify(d.domain)} hitSlop={6}><Text style={{ color: c.accent }}>{t('projects.check', 'Check')}</Text></Pressable> : null}
            <Pressable onPress={() => run(`dom:${p.id}`, () => P.removeDomain(instanceId, p.id, d.domain))} hitSlop={8} accessibilityLabel={t('common.remove', 'Remove')}><Feather name="x" size={16} color={c.textSecondary} /></Pressable>
          </View>
        ))}
        <View style={st.varAdd}>
          <TextInput value={domain} onChangeText={setDomain} placeholder="shop.example.com" placeholderTextColor={c.textGhost} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={[...input, { flex: 1, minWidth: 0 }]} />
          <Pressable onPress={addDomain} hitSlop={6} accessibilityLabel={t('common.add', 'Add')}><Feather name="plus" size={20} color={domain.trim() ? c.accent : c.textGhost} /></Pressable>
        </View>
        {records ? (
          <View style={[st.records, { borderColor: c.border }]}>
            <Text style={[st.note, { color: c.textSecondary }]}>{t('projects.recordsIntro', 'Add these at your domain’s DNS (Cloudflare, your registrar…), then tap Check:')}</Text>
            {(records.records || []).map((r, i) => (
              <Pressable key={i} onPress={() => copy(r.value)} style={st.record}>
                <Text style={[st.recType, { color: c.accent }]}>{r.type}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.textPrimary, fontSize: 13 }} selectable>{r.name}</Text>
                  <Text style={{ color: c.textSecondary, fontSize: 12 }} selectable>{r.value}</Text>
                  {r.why ? <Text style={{ color: c.textGhost, fontSize: 11 }}>{r.why}</Text> : null}
                </View>
                <Feather name="copy" size={14} color={c.textGhost} />
              </Pressable>
            ))}
          </View>
        ) : null}

        <Pressable onPress={onDelete} style={st.delete}><Text style={{ color: c.danger }}>{t('projects.delete', 'Delete this project')}</Text></Pressable>
      </ScrollView>
    </BottomSheet>
  );
}

function Btn({ c, icon, label, onPress, busy = false, primary = false }) {
  return (
    <Pressable onPress={busy ? undefined : onPress} style={[st.btn, { backgroundColor: primary ? c.accent : c.bgElevated }]} accessibilityRole="button">
      {busy ? <ActivityIndicator size="small" color={primary ? c.bgBase : c.accent} /> : <Feather name={icon} size={15} color={primary ? c.bgBase : c.textPrimary} />}
      <Text style={{ color: primary ? c.bgBase : c.textPrimary, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  step: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  handleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, alignSelf: 'flex-start' },
  pad: { padding: 18, paddingBottom: 40, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  title: { fontSize: 20, fontWeight: '700', flex: 1 },
  sub: { fontSize: 13 },
  err: { fontSize: 13 },
  addr: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginTop: 6 },
  addrText: { flex: 1, fontSize: 14 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  h: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 16 },
  log: { borderWidth: 1, borderRadius: 8, maxHeight: 220, padding: 10 },
  logText: { fontFamily: 'monospace', fontSize: 11 },
  varRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  varName: { fontFamily: 'monospace', fontSize: 13 },
  varAdd: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, height: 40, fontSize: 13 },
  note: { fontSize: 12, lineHeight: 17 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1, maxWidth: '100%' },
  records: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 8, marginTop: 6 },
  record: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recType: { fontFamily: 'monospace', fontSize: 12, width: 44 },
  delete: { alignSelf: 'center', paddingVertical: 14, marginTop: 10 },
});
