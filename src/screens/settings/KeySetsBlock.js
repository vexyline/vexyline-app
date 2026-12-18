/**
 * KEY SETS (round 99) — Settings → Privacy and security → Encryption. Asked for: "various encrypted
 * entities that we could use for a new wallet … it should be possible to create new ones in
 * Encryption", and "show 12 words … should take us to a section in encryption settings where we could
 * see the recovery phrase (keys for rooms and wallets are managed there)".
 *   Main          your recovery phrase (kept when encryption is set up or restored here)
 *   + New         12 new words, shown once — a new set of wallets
 *   Bring in      12 words from elsewhere (another wallet's, say)
 *   each set      show the words (after SecretGate, right here), use it for the wallet, rename, remove
 * The words stay in this phone's keychain; nothing of a key set goes to any host.
 *   params: { keySet, reveal } open that set at its words (from Wallet → … → Show recovery phrase);
 *           { newSet } open "New key set".
 */
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { SectionHeader, Card, Row, Footnote } from '../../components/settings/SettingsPrimitives';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import SecretGate from '../../components/wallet/SecretGate';
import { WordGrid } from '../../components/wallet/WalletKit';
import { notify } from '../../ui/notifyStore';
import * as K from '../../services/wallet/keyring';
import * as E2E from '../../services/e2e/e2e';
import { useSelector } from 'react-redux';
import { connectionOf } from '../../services/server/instances';

const { purposeOf } = K;
const NO_HOSTS = [];
import { wordsValid } from '../../services/wallet/hd';

export default function KeySetsBlock({ c, t, params }) {
  const [sets, setSets] = useState(K.keySetsNow());
  const [active, setActive] = useState(null);
  const [open, setOpen] = useState(params?.keySet || null);     // the set opened
  const [words, setWords] = useState(null);                       // its words, once the gate opened
  const [made, setMade] = useState(null);                         // { set, words } — new words, shown once
  const [mode, setMode] = useState(params?.newSet ? 'new' : null); // new | import | rename
  const [text, setText] = useState('');
  const read = () => { K.keySets().then(x => setSets([...x])); K.activeSet().then(a => setActive(a?.id || null)); };
  const hosts = useSelector(st => st.instances?.list || NO_HOSTS);
  const [moving, setMoving] = useState(null);   // the set rooms and wallets are moving to
  useEffect(() => { read(); return K.onKeys(read); }, []);
  useEffect(() => { if (params?.keySet) { setOpen(params.keySet); setWords(null); setMode(null); } }, [params?.keySet, params?.reveal]);
  useEffect(() => { if (params?.newSet) { setMode('new'); setOpen(null); } }, [params?.newSet]);
  // Round 124: "Bring in 12 words" asked for by a host's encrypted rooms (or New room / Join).
  useEffect(() => { if (params?.importSet) { setMode('import'); setOpen(null); setText(''); } }, [params?.importSet]);

  const toggle = (id) => { setWords(null); setMode(null); setOpen(open === id ? null : id); };
  const copy = (w) => { Clipboard.setStringAsync(w).catch(() => {}); notify({ kind: 'ok', icon: 'copy', text: t('common.copied', 'Copied') }); };
  const make = async () => { const r = await K.createKeySet(); setMade(r); setMode(null); setOpen(null); };
  const bring = async () => {
    try { const set = await K.importKeySet(text); setText(''); setMode(null); setOpen(set.id); notify({ kind: 'ok', icon: 'check', text: t('keys.brought', '“{{name}}” is on this phone', { name: set.name }) }); }
    catch { notify({ kind: 'error', icon: 'alert-triangle', text: t('keys.badWords', 'Those are not 12 valid words') }); }
  };
  // Round 108 — "key sets unified … both related to ROOMS AND WALLETS": one action moves BOTH to a set.
  // The wallet switches at once; the encrypted rooms on each host whose keys are on this device are
  // given to keys made from these words (the same rewrap as "Use my wallet's words"), then it is Main.
  const takeBoth = (k) => ConfirmDialogService.show({
    title: t('keys.bothTitle', 'Use “{{name}}” for rooms and wallets?', { name: k.name }),
    message: t('keys.bothBody', 'Your wallet shows this set’s coins, and your encrypted rooms open with its 12 words from now on — on any device. Every room key this device can read moves to the new keys first; the old words stop opening your rooms. Your other devices will need these words once.'),
    confirmLabel: t('keys.both', 'Use for rooms and wallets'),
    onConfirm: async () => {
      setMoving(k.id);
      let rooms = 0; const failed = [];
      try {
        await K.setActiveSet(k.id);
        for (const h of hosts) {
          if (!connectionOf(h.id) || !E2E.hasIdentity(h.id)) continue;
          try {
            if ((await E2E.wordsMatch(h.id, k.id)) !== 'same') rooms += (await E2E.useWalletWords(h.id, { setId: k.id })).rooms;
          } catch { failed.push(h.name || h.url || h.id); }
        }
        if (!failed.length) await K.setMainSet(k.id);
        notify(failed.length
          ? { kind: 'error', icon: 'alert-triangle', text: t('keys.bothFailed', 'The wallet uses “{{name}}”; rooms could not move on {{hosts}} — try again when connected.', { name: k.name, hosts: failed.join(', ') }) }
          : { kind: 'ok', icon: 'lock', text: t('keys.bothDone', '“{{name}}” opens your rooms and wallets ({{n}} rooms moved).', { name: k.name, n: rooms }) });
      } finally { setMoving(null); read(); }
    },
  });
  const purposeLabel = (k) => ({
    both: t('keys.forBoth', 'Rooms and wallets'),
    rooms: t('keys.forRooms2', 'Rooms (new ones by default) · the wallet uses another set'),
    wallets: t('keys.forWallets2', 'Wallets · and the rooms made with it'),
    none: t('keys.forNone2', 'Rooms made with it · pick it in New room'),
  }[purposeOf(k, active)]);
  const remove = (k) => ConfirmDialogService.show({
    title: t('keys.removeTitle', 'Remove “{{name}}” from this phone?', { name: k.name }),
    message: k.main
      ? t('keys.removeMainBody', 'These are your recovery phrase. Your encryption keys stay, but the wallets of these words leave this phone until you type the 12 words again. Have them written down first.')
      : t('keys.removeBody', 'Its wallets leave this phone; their funds stay where they are. Only its 12 words bring them back — have them written down first.'),
    confirmLabel: t('keys.remove', 'Remove from this phone'), destructive: true,
    onConfirm: async () => { await K.removeKeySet(k.id); setOpen(null); setWords(null); },
  });

  return (
    <>
      <SectionHeader title={t('keys.title2', 'Your key sets — rooms and wallets')} hint={t('keys.hint2', '12 words each')} />
      {!!made && (
        <View style={[s.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
          <Text style={[s.title, { color: c.textPrimary }]}>{t('keys.madeTitle', '“{{name}}” — its 12 words', { name: made.set.name })}</Text>
          <WordGrid c={c} words={made.words.split(' ')} />
          <Text style={[s.note, { color: c.textSecondary }]}>{t('keys.madeHint', 'Write them down in order. They open this key set’s wallets anywhere — Phantom, MetaMask, Cake Wallet. You can see them again here after your PIN or fingerprint.')}</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Pressable onPress={() => copy(made.words)} style={[s.btn, { borderColor: c.border }]} accessibilityRole="button"><Feather name="copy" size={15} color={c.textPrimary} /><Text style={[s.btnTxt, { color: c.textPrimary }]}>{t('common.copy', 'Copy')}</Text></Pressable>
            <Pressable onPress={() => setMade(null)} style={[s.btn, { backgroundColor: c.accent, borderColor: c.accent }]} accessibilityRole="button"><Feather name="check" size={15} color={c.bgBase} /><Text style={[s.btnTxt, { color: c.bgBase }]}>{t('e2e.phraseSaved', 'I saved it')}</Text></Pressable>
          </View>
        </View>
      )}
      <Card>
        {sets.map(k => (
          <Row key={k.id} icon={k.main ? 'shield' : 'key'} iconColor={k.main ? c.accent : undefined} label={k.name}
            value={moving === k.id ? t('keys.moving', 'Moving rooms and wallets here…') : purposeLabel(k)}
            right={<Feather name={open === k.id ? 'chevron-up' : 'chevron-down'} size={16} color={c.textGhost} />}
            onPress={() => toggle(k.id)} />
        ))}
        <Row icon="plus" iconColor={c.accent} label={t('keys.new', 'New key set')} value={t('keys.newHint', '12 new words — new, empty wallets')} onPress={() => { setOpen(null); setMode(mode === 'new' ? null : 'new'); }} />
        <Row icon="download" label={t('keys.bring', 'Bring in 12 words')} value={t('keys.bringHint', 'Words from another wallet')} onPress={() => { setOpen(null); setText(''); setMode(mode === 'import' ? null : 'import'); }} />
      </Card>

      {mode === 'new' && (
        <View style={[s.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
          <Text style={[s.title, { color: c.textPrimary }]}>{t('keys.newTitle', 'Make a new key set?')}</Text>
          <Text style={[s.note, { color: c.textSecondary }]}>{t('keys.newBody', 'New 12 words are made on this phone — their own Solana, Ethereum, BNB, Monero and Wownero wallets, apart from your others. Switch between key sets in Wallet → … → Key set.')}</Text>
          <Pressable onPress={make} style={[s.btn, { backgroundColor: c.accent, borderColor: c.accent, alignSelf: 'flex-start' }]} accessibilityRole="button"><Feather name="plus" size={15} color={c.bgBase} /><Text style={[s.btnTxt, { color: c.bgBase }]}>{t('keys.make', 'Make 12 new words')}</Text></Pressable>
        </View>
      )}
      {mode === 'import' && (
        <View style={[s.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
          <TextInput value={text} onChangeText={setText} multiline autoCapitalize="none" autoCorrect={false} spellCheck={false}
            placeholder={t('e2e.enterPlaceholder', 'The 12 words, in order, with spaces')} placeholderTextColor={c.textGhost}
            style={[s.input, { color: c.textPrimary, borderColor: wordsValid(text) ? c.accent : c.border, backgroundColor: c.bgBase }]} />
          <Pressable onPress={wordsValid(text) ? bring : undefined} style={[s.btn, { alignSelf: 'flex-start', backgroundColor: wordsValid(text) ? c.accent : c.bgBase, borderColor: wordsValid(text) ? c.accent : c.border }]} accessibilityRole="button">
            <Text style={[s.btnTxt, { color: wordsValid(text) ? c.bgBase : c.textGhost }]}>{t('keys.bringNow', 'Bring them in')}</Text>
          </Pressable>
        </View>
      )}

      {(() => {
        const k = sets.find(x => x.id === open);
        if (!k) return null;
        return (
          <View style={[s.card, { backgroundColor: c.bgElevated, borderColor: c.border }]}>
            {mode === 'rename' ? (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput value={text} onChangeText={setText} autoFocus maxLength={40} style={[s.input, { flex: 1, minHeight: 40, color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }]} />
                <Pressable onPress={async () => { await K.renameKeySet(k.id, text); setMode(null); }} style={[s.btn, { backgroundColor: c.accent, borderColor: c.accent }]} accessibilityRole="button"><Text style={[s.btnTxt, { color: c.bgBase }]}>{t('common.save', 'Save')}</Text></Pressable>
              </View>
            ) : words ? (<>
              <WordGrid c={c} words={words.split(' ')} />
              <Pressable onPress={() => copy(words)} style={[s.btn, { borderColor: c.border, alignSelf: 'flex-start' }]} accessibilityRole="button"><Feather name="copy" size={15} color={c.textPrimary} /><Text style={[s.btnTxt, { color: c.textPrimary }]}>{t('common.copy', 'Copy')}</Text></Pressable>
            </>) : (
              <SecretGate c={c} t={t} title={t('keys.showTitle', 'Show the 12 words of “{{name}}”?', { name: k.name })}
                body={k.main ? t('wallet.showWordsBody', 'They open your wallets and your encrypted rooms. Make sure no one is looking.') : t('keys.showBody', 'They open this key set’s wallets. Make sure no one is looking.')}
                cta={t('wallet.show', 'Show')} onOpen={async () => setWords(await K.wordsOf(k.id))} />
            )}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {purposeOf(k, active) !== 'both' && <Pressable onPress={moving ? undefined : () => takeBoth(k)} style={[s.btn, { borderColor: c.accent, opacity: moving ? 0.5 : 1 }]} accessibilityRole="button"><Feather name="link" size={15} color={c.accent} /><Text style={[s.btnTxt, { color: c.accent }]}>{t('keys.both', 'Use for rooms and wallets')}</Text></Pressable>}
              <Pressable onPress={() => { setText(k.name); setMode('rename'); }} style={[s.btn, { borderColor: c.border }]} accessibilityRole="button"><Feather name="edit-2" size={15} color={c.textPrimary} /><Text style={[s.btnTxt, { color: c.textPrimary }]}>{t('keys.rename', 'Rename')}</Text></Pressable>
              <Pressable onPress={() => remove(k)} style={[s.btn, { borderColor: c.border }]} accessibilityRole="button"><Feather name="trash-2" size={15} color={c.danger} /><Text style={[s.btnTxt, { color: c.danger }]}>{t('keys.remove', 'Remove from this phone')}</Text></Pressable>
            </View>
          </View>
        );
      })()}
      <Footnote>{t('keys.foot4', 'Each key set is 12 words (BIP-39), kept only in this phone’s keychain. Every key set here opens its encrypted rooms by itself — on any device, the same words bring them back. New encrypted rooms use Main unless you pick another set in New room. “Use for rooms and wallets” makes a set Main and the wallet’s.')}</Footnote>
    </>
  );
}

const s = StyleSheet.create({
  card: { marginHorizontal: 16, marginBottom: 10, padding: 16, borderRadius: 14, borderWidth: 1, gap: 12 },
  title: { fontSize: 15, fontWeight: '600' },
  note: { fontSize: 12, lineHeight: 17 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 10, borderWidth: 1 },
  btnTxt: { fontSize: 14, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 80, fontSize: 15, textAlignVertical: 'top' },
});
