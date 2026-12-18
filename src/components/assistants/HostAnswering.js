/**
 * "ANSWERS ON" (round 37 P2, simplified in round 42 A6) — this phone, or
 * your host. On the host it answers with what "Answers with" above says (its
 * first provider and model; the key sealed to the host from this phone) — no
 * second provider form. Its instructions go with it and follow its changes.
 * Off the host's reach, this phone answers as before.
 */
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, TextInput } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { SectionHeader, Card, Segmented, Footnote } from '../settings/SettingsPrimitives';
import { updateContact } from '../../store/slices/contactsSlice';
import { hostConfig, hostUsage } from '../../services/server/hostRuns';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import { hostSpecOf, pushHostConfig, fallbackSpecsOf, replyStyleOf } from '../../features/assistants/hostConfig';
import { assistantHandle } from '../../features/people/handles';

const EMPTY = [];

/**
 * Saved with the screen's ✓ (round 52): `ref.current.saveIfChanged()` — it had a Save button of its
 * own, and a choice made here and closed with ✓ was lost ("I chose my phone and it still says host").
 */
function HostAnswering({ assistant, theme, t, onlyHost = null }, ref) {
  const c = theme.colors;
  const dispatch = useDispatch();
  // In a server's settings (round 51): this phone or THAT server's host — never another host.
  const allHosts = useSelector(st => st.instances?.list || EMPTY);
  // Vexyline Cloud first (round 85, asked for), then your own hosts.
  const hosts = useMemo(() => (onlyHost ? allHosts.filter(h => h.id === onlyHost) : [...allHosts].sort((a, b) => (b.mode === 'hosted') - (a.mode === 'hosted'))), [allHosts, onlyHost]);
  const hostName = (h) => (h?.mode === 'hosted' ? t('cloud.name', 'Vexyline Cloud') : (h?.name || h?.url || t('assistant.host.onHost', 'My host')));
  const connections = useSelector(st => st.connections?.connections || EMPTY);
  const [hostId, setHostId] = useState((onlyHost || assistant.hostInstance || hosts[0]?.id) || null);
  const [on, setOn] = useState(null);         // 'device' | 'host' (null: loading)
  const [daily, setDaily] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [today, setToday] = useState(null);
  const spec = useMemo(() => hostSpecOf(assistant, connections), [assistant, connections]);
  const fallbacks = useMemo(() => fallbackSpecsOf(assistant, connections), [assistant, connections]);
  const machines = useMemo(() => connections.filter(x => x.kind === 'runner'), [connections]);
  // How its replies look and which machine it works on (round 43 A1/A5) — kept on the assistant, sent with Save.
  const [style, setStyle] = useState(() => replyStyleOf(assistant));
  const [machine, setMachine] = useState(assistant.hostMachine || null);
  const loaded = useRef(null);
  const saveRef = useRef(null);
  useImperativeHandle(ref, () => ({ saveIfChanged: () => saveRef.current?.() }), []);

  useEffect(() => {
    if (!hostId) return undefined;
    let live = true;
    setOn(null); setError(null);
    hostUsage(hostId, 1).then(u => { if (live) setToday(u.filter(x => x.assistant === assistant.id && x.day === new Date().toISOString().slice(0, 10)).reduce((n, x) => n + x.tokensIn + x.tokensOut, 0)); }).catch(() => {});
    hostConfig(hostId, assistant.id).then((h) => {
      if (!live) return;
      const where = h?.answersOn === 'host' ? 'host' : 'device';
      setOn(where);
      setDaily(h?.dailyTokens ? String(h.dailyTokens) : '');
      loaded.current = { on: where, daily: h?.dailyTokens ? String(h.dailyTokens) : '' };
      // What the host says is what happens: the phone's copy follows it (they disagreed — the screen
      // said "host" while this phone answered).
      if ((assistant.answersOn === 'host') !== (where === 'host')) dispatch(updateContact({ id: assistant.id, answersOn: where, hostInstance: hostId }));
    }).catch((e) => { if (live) { setError(serverText(e)); setOn('device'); } });
    return () => { live = false; };
  }, [hostId, assistant.id]);

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const next = { ...assistant, replyStyle: style, hostMachine: machine };
      const saved = await pushHostConfig(hostId, next, connections, { answersOn: on, dailyTokens: daily });
      dispatch(updateContact({ id: assistant.id, answersOn: saved.answersOn, hostInstance: hostId, replyStyle: style, hostMachine: machine }));
      loaded.current = { on: saved.answersOn === 'host' ? 'host' : 'device', daily, style, machine };
      notify({ kind: 'ok', icon: 'check', text: saved.answersOn === 'host' ? t('assistant.host.savedHost', '{{name}} answers on your host now', { name: assistant.name }) : t('assistant.host.savedPhone', '{{name}} answers on this phone', { name: assistant.name }) });
    } catch (e) { setError(serverText(e) || e?.message); throw e; } finally { setBusy(false); }
  };
  saveRef.current = async () => {
    const l = loaded.current;
    if (!hostId || on === null || !l) return;
    const changed = l.on !== on || (on === 'host' && (l.daily !== daily || (l.style && l.style !== style) || (l.machine !== undefined && l.machine !== machine)));
    if (!changed) return;
    if (on === 'host' && !spec) throw new Error(t('assistant.host.needsCloud', 'Its first model in "Answers with" runs on this phone. Choose a provider there to answer on a host.'));
    await save();
  };
  if (!hosts.length) return null;
  const blocked = on === 'host' && !spec;
  return (
    <View>
      <SectionHeader title={t('assistant.host.title', 'Answers on')} hint={t('assistant.host.hint', 'Your host can answer for it while this phone sleeps')} />
      <Card>
        <View style={st.pad}>
          {hosts.length > 1 && (
            <View style={st.chips}>
              {hosts.map(h => (
                <Pressable key={h.id} onPress={() => setHostId(h.id)} style={[st.chip, { borderColor: h.id === hostId ? c.accent : c.border, backgroundColor: h.id === hostId ? `${c.accent}22` : 'transparent' }]} accessibilityRole="button" accessibilityState={{ selected: h.id === hostId }}>
                  <Text style={{ color: c.textPrimary, fontSize: 13 }}>{hostName(h)}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {on === null ? <ActivityIndicator color={c.accent} /> : (
            <>
              <Segmented options={['device', 'host']} value={on}
                format={v => (v === 'host' ? hostName(hosts.find(h => h.id === hostId)) : t('assistant.host.onPhone', 'This phone'))}
                onChange={setOn} />
              {on === 'host' && (
                <Text style={{ fontSize: 13, lineHeight: 18, color: spec ? c.textSecondary : c.warning || c.danger }}>
                  {spec
                    ? t('assistant.host.withTier', 'With {{label}} · {{model}} — as in "Answers with". Its key is sealed to the host from this phone.', { label: spec.label, model: spec.model })
                    : t('assistant.host.needsCloud', 'Its first model in "Answers with" runs on this phone. Choose a provider there to answer on a host.')}
                </Text>
              )}
              {on === 'host' && !!spec && fallbacks.length > 0 && (
                <Text style={{ fontSize: 12.5, color: c.textGhost }}>
                  {t('assistant.host.fallbacks', 'If it fails before writing a word: {{list}}', { list: fallbacks.map(f => `${f.label} · ${f.model}`).join(', ') })}
                </Text>
              )}
              {on === 'host' && (
                <View style={{ gap: 6 }}>
                  <Text style={[st.label, { color: c.textSecondary }]}>{t('assistant.host.style', 'Its replies')}</Text>
                  <Segmented options={['work', 'person']} value={style}
                    format={v => (v === 'person' ? t('assistant.host.stylePerson', 'Like a person') : t('assistant.host.styleWork', 'Show its work'))}
                    onChange={setStyle} />
                  <Text style={{ fontSize: 12.5, lineHeight: 17, color: c.textGhost }}>
                    {style === 'person'
                      ? t('assistant.host.stylePersonHint', 'Its words only: no steps, no model or provider in the message info, and its work is not listed in Jobs — for a companion.')
                      : t('assistant.host.styleWorkHint', 'Like on this phone: the steps it takes (searches, commands, files) and the message info — for technical work.')}
                  </Text>
                </View>
              )}
              {on === 'host' && machines.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Text style={[st.label, { color: c.textSecondary }]}>{t('assistant.host.machine', 'Its machine')}</Text>
                  <View style={st.chips}>
                    {[null, ...machines.map(m => m.id)].map((id) => {
                      const m = machines.find(x => x.id === id);
                      const sel = (machine || null) === id;
                      return (
                        <Pressable key={id || 'none'} onPress={() => setMachine(id)} accessibilityRole="radio" accessibilityState={{ selected: sel }}
                          style={[st.chip, { borderColor: sel ? c.accent : c.border, backgroundColor: sel ? `${c.accent}22` : 'transparent' }]}>
                          <Text style={{ color: c.textPrimary, fontSize: 13 }}>{m ? (m.label || t('assistant.host.aMachine', 'Machine')) : t('assistant.host.noMachine', 'None')}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={{ fontSize: 12.5, lineHeight: 17, color: c.textGhost }}>
                    {t('assistant.host.machineHint', 'On the host it runs commands and makes files there — in servers too, for people allowed to run commands. The host must reach it (same network, VPN or tunnel); its token is sealed to the host.')}
                  </Text>
                </View>
              )}
              {on === 'host' && (
                <TextInput value={daily} onChangeText={v => setDaily(v.replace(/\D/g, ''))} keyboardType="number-pad"
                  placeholder={t('assistant.host.budget', 'Tokens a day (empty: no limit)')} placeholderTextColor={c.textGhost}
                  style={[st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
              )}
              {on === 'host' && today != null && (
                <Text style={{ color: c.textGhost, fontSize: 12.5 }}>
                  {daily ? t('assistant.host.usedOf', 'Today: {{n}} of {{max}} tokens', { n: today.toLocaleString(), max: Number(daily).toLocaleString() }) : t('assistant.host.used', 'Today: {{n}} tokens', { n: today.toLocaleString() })}
                </Text>
              )}
              {!!error && <Text style={{ color: c.danger, fontSize: 12.5 }}>{error}</Text>}
              {busy ? <ActivityIndicator color={c.accent} /> : (
                <Text style={{ fontSize: 12.5, color: c.textGhost }}>{blocked ? '' : t('assistant.host.savedWithCheck', 'Saved with ✓ at the top')}</Text>
              )}
            </>
          )}
        </View>
      </Card>
      <Footnote>
        {t('assistant.host.note2', 'On your host it answers in your synced rooms and in the servers it is in, for anyone there who asks it (@{{handle}}) — while this phone sleeps. Assistants added to a server answer on its host this way by themselves.', { handle: assistantHandle(assistant) })}
      </Footnote>
    </View>
  );
}

export default forwardRef(HostAnswering);

const st = StyleSheet.create({
  pad: { padding: 14, gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 14.5 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  save: { height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
});
