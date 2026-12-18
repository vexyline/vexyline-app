/**
 * ENCRYPTION (round 96, asked for: "end-to-end encrypted rooms … all settings for the device in
 * Settings → Privacy and security → Encryption … the key only on the device, but retrievable on another
 * device from a secret word, never exposing anything the server could read").
 *
 * Per account (Vexyline Cloud, or a host of your own):
 *   Set up       — keys made on this device; a RECOVERY PHRASE of 12 English words shown once.
 *   Restore      — on another device: type the words; the locked bundle from the host opens here.
 *   Start over   — the phrase is lost (round 97): new keys and a new phrase. Rooms with others come
 *                  back (their devices give you the keys again); a room only you were in stays locked.
 *   New phrase   — the same keys, a new phrase (the old one stops working).
 *   Safety code  — compare it with a contact in person: the same on both sides = the same keys.
 *   Forget here  — this device lets go of the keys (encrypted rooms leave it until the phrase).
 * Round 97: the state is a card (not a row that looks like a button), making keys shows its steps and
 * a progress bar (it took seconds with nothing moving), the phrase is a grid of numbered words, and
 * typing it back checks each word and the whole phrase as you go.
 * The host keeps your PUBLIC keys and the bundle LOCKED with the phrase; it never sees the phrase,
 * your private keys, a room key or a message.
 * Round 124 ("isn't it redundant … make it straightforward"): the KEY SETS above are the keys. Rooms
 * open by themselves with any key set on this device; nothing is typed here any more (Restore, New
 * recovery phrase and Forget went — the words live in the key sets). Each host says which key set
 * opens its rooms; only words that are no key set here ask for "Bring in 12 words".
 *   navigate('SettingsEncryption', { instanceId? })
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Animated, Easing } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { notify } from '../../ui/notifyStore';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { serverText } from '../../services/server/protocol';
import { connectionOf } from '../../services/server/instances';
import * as E2E from '../../services/e2e/e2e';
import * as K from '../../services/wallet/keyring';
import { adoptLockedRooms } from '../../services/server/roomSync';
import KeySetsBlock from './KeySetsBlock';
import { afterInteractions } from '../../utils/afterInteractions';

const EMPTY = [];

export default function EncryptionScreen({ route }) {
  const t = useT();
  const c = useTheme().colors;
  const all = useSelector(st => st.instances?.list || EMPTY);
  const only = route?.params?.instanceId || null;
  const hosts = only ? all.filter(h => h.id === only) : all;
  const [importAt, setImportAt] = useState(null);   // round 124: "Bring in 12 words" asked from a host's block
  return (
    <SettingsPage title={t('e2e.title', 'Encryption')} subtitle={t('e2e.subtitle2', 'Your 12 words open your encrypted rooms and your wallets — keys only on your devices')} icon="lock">
      {/* Round 108: ONE place for the words of both — the key sets first, always; each host's
          encrypted rooms below, saying which set opens them. */}
      {!only ? <KeySetsBlock c={c} t={t} params={{ ...(route?.params || {}), ...(importAt ? { importSet: importAt } : {}) }} /> : null}
      {!hosts.length && <Footnote>{t('e2e.noHosts', 'Sign in to Vexyline Cloud or link a host to have encrypted rooms.')}</Footnote>}
      {hosts.map(h => <HostBlock key={h.id} h={h} onImport={() => setImportAt(Date.now())} />)}
      <Footnote>{t('e2e.how', 'Keys: X25519 with ML-KEM-768 (post-quantum), messages and files sealed with XChaCha20-Poly1305. The host stores only ciphertext, your public keys and your keys locked with your recovery phrase — it cannot read your encrypted rooms. Without the phrase, nobody can bring your keys back, not even Vexyline.')}</Footnote>
    </SettingsPage>
  );
}

/**
 * What this account's encryption is, as a card (a state, not a button). Round 124 ("isn't it redundant
 * … make it straightforward"): the key sets above ARE the keys — there is nothing to bring here:
 *   on         open on this device, with that key set (and any other key set the account uses)
 *   needWords  this account's rooms open with 12 words that are no key set here — add them above
 *   off        no encrypted rooms yet: the first one is made with your key set
 */
function StateCard({ st, t, c }) {
  const kind = st == null ? 'checking' : st.here ? 'on' : st.hostHas ? 'needWords' : 'off';
  const look = {
    checking: { icon: 'loader', tint: c.textGhost, title: t('e2e.checking', 'Checking…'), body: '' },
    on: { icon: 'lock', tint: c.accent,
      title: st?.setName ? t('e2e.openWith', 'Open on this device — with “{{name}}”', { name: st.setName }) : t('e2e.onHere', 'On — your keys are on this device'),
      body: st?.others?.length ? t('e2e.alsoWith', 'Rooms on {{names}} open here too.', { names: st.others.join(', ') }) : t('e2e.onHereHint', 'Your encrypted rooms are readable here') },
    needWords: { icon: 'key', tint: c.warning, title: t('e2e.needWordsTitle', 'Your rooms here use other 12 words'), body: t('e2e.needWordsBody', 'They are not a key set on this device yet. Add them with “Bring in 12 words” above — your encrypted rooms open by themselves.') },
    off: { icon: 'unlock', tint: c.textSecondary, title: t('e2e.offAuto', 'No encrypted rooms yet'), body: t('e2e.offAutoHint', 'New room → End-to-end encrypted: its keys come from your key set — nothing to set up.') },
  }[kind];
  return (
    <View style={[s.state, { backgroundColor: c.bgElevated, borderColor: c.border }]} accessibilityRole="summary">
      <View style={[s.stateIcon, { backgroundColor: kind === 'on' ? c.accentMuted : kind === 'needWords' ? `${c.warning}22` : c.bgBase }]}>
        {kind === 'checking' ? <ActivityIndicator size="small" color={c.textGhost} /> : <Feather name={look.icon} size={18} color={look.tint} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={[s.stateTitle, { color: c.textPrimary }]}>{look.title}</Text>
        {!!look.body && <Text style={[s.stateBody, { color: c.textSecondary }]}>{look.body}</Text>}
      </View>
    </View>
  );
}

/** Making keys / moving rooms: each step, with a bar while the slow part runs. */
function WorkCard({ work, t, c }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const steps = work.kind === 'adopt'
    ? [['read', t('e2e.step.read', 'Opening your rooms’ keys')], ['keys', t('e2e.step.fromWords', 'Making keys from your wallet’s 12 words')], ['send', t('e2e.step.rewrap', 'Giving your rooms to the new keys')], ['done', t('e2e.step.ready', 'Ready')]]
    : [['keys', t('e2e.step.keys', 'Making your keys — X25519 and ML-KEM-768')], ['lock', t('e2e.step.lock2', 'Locking them with your recovery phrase')], ['send', t('e2e.step.send', 'Giving the host your public keys')], ['done', t('e2e.step.ready', 'Ready')]];
  const at = Math.max(0, steps.findIndex(x => x[0] === work.stage));
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View style={[s.work, { backgroundColor: c.bgElevated, borderColor: c.border }]} accessibilityLiveRegion="polite">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Animated.View style={[s.workIcon, { backgroundColor: c.accentMuted, transform: [{ rotate }] }]}>
          <Feather name="key" size={18} color={c.accent} />
        </Animated.View>
        <Text style={[s.stateTitle, { color: c.textPrimary, flex: 1 }]}>{work.kind === 'adopt' ? t('e2e.working.adopt', 'Moving your rooms to your wallet’s words…') : t('e2e.working.make', 'Making your keys…')}</Text>
      </View>
      {steps.map(([key, label], i) => {
        const done = i < at || work.stage === 'done';
        const now = i === at && work.stage !== 'done';
        return (
          <View key={key} style={s.step}>
            <View style={[s.dot, { borderColor: done || now ? c.accent : c.border, backgroundColor: done ? c.accent : 'transparent' }]}>
              {done ? <Feather name="check" size={11} color={c.bgBase} /> : now ? <View style={[s.dotNow, { backgroundColor: c.accent }]} /> : null}
            </View>
            <Text style={{ flex: 1, fontSize: 13, color: done || now ? c.textPrimary : c.textGhost, fontWeight: now ? '500' : '400' }}>{label}</Text>
          </View>
        );
      })}
      {work.stage === 'lock' && (
        <View style={[s.bar, { backgroundColor: c.bgBase }]}>
          <View style={[s.barFill, { backgroundColor: c.accent, width: `${Math.round(Math.max(0.04, work.progress || 0) * 100)}%` }]} />
        </View>
      )}
      <Text style={{ fontSize: 12, color: c.textGhost }}>{t('e2e.working.hint', 'All of it happens on this device. It takes a few seconds — that slowness is what makes guessing a phrase hopeless.')}</Text>
    </View>
  );
}

function HostBlock({ h, onImport }) {
  const c = useTheme().colors;
  const t = useT();
  const name = h.mode === 'hosted' ? t('cloud.name', 'Vexyline Cloud') : (h.name || h.url);
  const [st, setSt] = useState(null);           // { here, hostHas, setName, others }
  const [work, setWork] = useState(null);       // { kind, stage, progress } while keys are made / moved
  const online = !!connectionOf(h.id);

  const [match, setMatch] = useState(null);     // round 102: 'same' | 'different' | 'noWallet' | 'noKeys'
  const load = useCallback(() => {
    E2E.wordsMatch(h.id).then(setMatch).catch(() => setMatch(null));
    return E2E.keysState(h.id).then(setSt).catch(() => setSt({ here: E2E.hasIdentity(h.id), hostHas: null }));
  }, [h.id]);
  // Round 119: after the page is on screen — the words check is heavy the first time (e2e.wordsMatch).
  // Round 124: again when the key sets change (words brought in open the rooms by themselves).
  useEffect(() => { const task = afterInteractions(load); const off = K.onKeys(() => { load(); adoptLockedRooms(h.id); }); return () => { task.cancel(); off(); }; }, [load, h.id]);

  // Progress: at most ~12 updates a second (the lock reports far more often).
  const lastTick = useRef(0);
  const progress = (p) => { const now = Date.now(); if (now - lastTick.current > 80 || p >= 1) { lastTick.current = now; setWork(w => (w ? { ...w, progress: p } : w)); } };
  const stage = (sg) => setWork(w => (w ? { ...w, stage: sg, progress: 0 } : w));

  const run = async (kind, first, fn) => {
    setWork({ kind, stage: first, progress: 0 });
    try { return await fn(); } catch (e) {
      notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || String(e?.message || e) });
      return null;
    } finally { setWork(null); load(); }
  };

  // The words are lost: new keys from Main (rooms with others come back from their devices).
  const startOver = () => ConfirmDialogService.show({
    title: t('e2e.startOverTitle', 'Start over with new keys?'),
    message: t('e2e.startOverBody2', 'Use this only when the 12 words of these rooms are lost. Your main key set becomes their keys: encrypted rooms with other people come back as soon as one of them opens the room; a room only you were in cannot be read again.'),
    confirmLabel: t('e2e.startOver', 'Start over with new keys'), destructive: true,
    onConfirm: () => run('setup', 'keys', async () => {
      await E2E.setupEncryption(h.id, { onStage: stage, onProgress: progress });
      notify({ kind: 'ok', icon: 'lock', text: t('e2e.startedOver', 'New keys from your main key set — your rooms with others are coming back') });
      adoptLockedRooms(h.id);
    }),
  });
  // Round 102: rooms made with old keys (no key set's) move to Main's words.
  const adopt = () => ConfirmDialogService.show({
    title: t('e2e.adoptTitle', 'Use your wallet’s 12 words for rooms too?'),
    message: t('e2e.adoptBody', 'Your encrypted rooms now open with other words than your wallet. After this, your wallet’s 12 words open both — on any device — and the old room words stop working. Every room key this device can read moves to the new keys first. Your other devices will need the wallet’s words once.'),
    confirmLabel: t('e2e.adopt', 'Use my wallet’s words'),
    onConfirm: () => run('adopt', 'read', async () => {
      const r = await E2E.useWalletWords(h.id, { onStage: stage, onProgress: progress });
      notify({ kind: 'ok', icon: 'lock', text: t('e2e.adopted', 'Done — your wallet’s 12 words open your rooms too ({{n}} rooms moved).', { n: r.rooms }) });
    }),
  });
  const code = st?.here ? E2E.safetyCodeOf(h.id) : null;

  return (
    <>
      <SectionHeader title={t('e2e.roomsOn', 'Encrypted rooms · {{host}}', { host: name })} hint={h.handle ? `@${h.handle}` : undefined} />
      {work ? <WorkCard work={work} t={t} c={c} /> : <StateCard st={st} t={t} c={c} />}
      {st != null && online && !work && (code || st.hostHas || (st.here && match === 'different')) && (
        <Card>
          {!!code && <Row icon="shield" label={t('e2e.safety', 'Your safety code')} value={code} onPress={() => { Clipboard.setStringAsync(code).catch(() => {}); notify({ kind: 'ok', icon: 'copy', text: t('common.copied', 'Copied') }); }} />}
          {!st.here && st.hostHas && <Row icon="download" iconColor={c.accent} label={t('keys.bring', 'Bring in 12 words')} value={t('e2e.bringHint', 'The words these rooms use — they open by themselves')} onPress={onImport} />}
          {!st.here && st.hostHas && <Row icon="rotate-ccw" label={t('e2e.startOver', 'Start over with new keys')} value={t('e2e.startOverHint2', 'Lost those words? Your main key set takes over')} onPress={startOver} />}
          {st.here && match === 'different' && <Row icon="link" iconColor={c.warning} label={t('e2e.adopt2', 'Use my main key set here')} value={t('e2e.adoptHint2', 'These rooms open with words that are none of your key sets — make it one set of 12')} onPress={adopt} />}
        </Card>
      )}
      {!online && <Footnote>{t('e2e.offline', 'Not connected to this host right now.')}</Footnote>}
    </>
  );
}

// Round 98: the same sizes as the other settings pages (cards 14, labels 15, values 13, notes 12).
const s = StyleSheet.create({
  state: { marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 16, paddingVertical: 12, minHeight: 58, borderRadius: 14, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  stateIcon: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  stateTitle: { fontSize: 15, fontWeight: '500' },
  stateBody: { fontSize: 13, lineHeight: 18 },
  work: { marginHorizontal: 16, marginBottom: 10, padding: 16, borderRadius: 14, borderWidth: 1, gap: 10 },
  workIcon: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  dotNow: { width: 7, height: 7, borderRadius: 4 },
  bar: { height: 4, borderRadius: 2, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
});
