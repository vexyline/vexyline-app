/**
 * The wallet's sheets (round 99): Receive, Send (any coin or token), More (public keys, recovery
 * phrase, key sets, networks and nodes), Add (+), and typing 12 words. Every secret is shown or used
 * only after SecretGate — IN the sheet (round 98's lock screen opened under it and did nothing).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../../components/ui/BottomSheet';
import { SheetHead } from '../../components/sheets/EntitySheetKit';
import CoinMark from '../../components/wallet/CoinMark';
import SecretGate from '../../components/wallet/SecretGate';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { WordGrid, MenuRow, ws as st } from '../../components/wallet/WalletKit';
import { notify } from '../../ui/notifyStore';
import * as W from '../../services/wallet/walletStore';
import * as K from '../../services/wallet/keyring';
import { chainOf, shortAddress, addressOf } from '../../services/wallet/chains';
import { isUtxo } from '../../services/wallet/utxo';

export { addressOf };
import { mintDecimals, checkSolAddress } from '../../services/wallet/solana';
import { tokenDecimals, checkEvmAddress } from '../../services/wallet/evm';
import { wordsValid } from '../../services/wallet/hd';
import { nodesOf, myNodes, setMyNode, nodeUrlOk, checkNetwork, loadNodes, loadExplorerApis, explorerApiOf, explorerApiOk, setExplorerApi } from '../../services/wallet/networks';
import { checkOwnNode } from '../../services/wallet/xmr/chain';
import { addEvmNet, removeEvmNet, customNets, loadEvmNets, onEvmNets, isEvmChain } from '../../services/wallet/evmNets';
import { netName, offerable, addAsset, customToken, searchAssets } from '../../services/wallet/assets';
import { rescanFrom, chainTop, testChain, checkReceived } from '../../services/wallet/xmr/wallet';
import { fmtAmount } from '../../services/wallet/format';
import { testLines } from '../../components/wallet/XmrSync';



export { ReceiveSheet, SendSheet } from './WalletPay';

// ── More: layers in one sheet ──
export function MoreSheet({ c, t, asset, pub, onClose, copy, onPhrase12, onManageSets, onRemoveAsset }) {
  const [page, setPage] = useState('menu');   // menu | keys | phrase | seed25 | sets | nodes | rescan
  const [secret, setSecret] = useState(null); // words / a key, once the gate opened
  const [sets, setSets] = useState(K.keySetsNow());
  const [activeId, setActiveId] = useState(pub?.setId);
  useEffect(() => { K.keySets().then(x => setSets([...x])); return K.onKeys(() => { setSets([...K.keySetsNow()]); K.activeSet().then(s => setActiveId(s?.id)); }); }, []);
  const cryptonote = asset.chain === 'xmr' || asset.chain === 'wow';
  const ch = chainOf(asset.chain);
  const go = (p) => { setSecret(null); setPage(p); };
  const titles = {
    menu: t('wallet.more', 'More'),
    keys: cryptonote ? t('wallet.publicKeys', 'Public keys') : isUtxo(asset.chain) ? t('wallet.keysTitle', 'Address and keys') : t('wallet.yourAddress', 'Your address'),
    phrase: t('wallet.recovery', 'Recovery phrase'),
    seed25: t('wallet.seed25Title', '25 words for {{coin}}', { coin: ch.name }),
    sets: t('wallet.keySets', 'Key sets'),
    nodes: t('wallet.networks', 'Networks and nodes'),
    rescan: t('wallet.xmr.rescan2', 'Scan from a block or a date'),
  };
  const back = page === 'menu' ? null : () => go(page === 'seed25' ? 'phrase' : 'menu');
  const forget = () => ConfirmDialogService.show({
    title: t('wallet.forgetTitle2', 'Remove “{{name}}” from this phone?', { name: pub?.name || '' }),
    message: t('wallet.forgetBody', 'The funds stay where they are; your 12 words bring the wallet back. Without the words, no one can.'),
    confirmLabel: t('wallet.forget', 'Remove from this phone'), destructive: true,
    onConfirm: async () => { await W.forgetWords(); onClose(); },
  });
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.78} eager header={<SheetHead c={c} t={t} title={titles[page]} onBack={back} />}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {page === 'menu' && (<>
          <MenuRow c={c} icon="key" label={titles.keys} value={cryptonote ? t('wallet.publicKeysHint', 'Address, public spend and view keys') : shortAddress(addressOf(asset, pub), 6)} onPress={() => go('keys')} />
          <MenuRow c={c} icon="eye" label={t('wallet.showRecovery', 'Show recovery phrase')} value={cryptonote ? t('wallet.showRecoveryHint2', '12 words for all wallets, or 25 for {{coin}}', { coin: ch.name }) : t('wallet.showRecoveryHint', '12 words — in Encryption')} onPress={() => (cryptonote ? go('phrase') : onPhrase12())} />
          <MenuRow c={c} icon="layers" label={t('wallet.keySet', 'Key set')} value={pub?.name} onPress={() => go('sets')} />
          {(asset.chain === 'xmr' || asset.chain === 'wow') && <MenuRow c={c} icon="rotate-ccw" label={titles.rescan} value={t('wallet.xmr.rescanHint', 'Payments from before this wallet was made here? Scan further back.')} onPress={() => go('rescan')} />}
          <MenuRow c={c} icon="globe" label={titles.nodes} value={t('wallet.networksHint', 'The default nodes, or your own')} onPress={() => go('nodes')} />
          {asset.kind !== 'coin' || !['sol', 'xmr', 'wow', 'btc', 'ltc'].includes(asset.id) ? <MenuRow c={c} icon="eye-off" label={t('wallet.hideAsset', 'Hide {{coin}}', { coin: asset.symbol })} value={t('wallet.hideAssetHint', 'The funds stay; + brings it back')} onPress={() => onRemoveAsset(asset)} right={null} /> : null}
          <MenuRow c={c} icon="log-out" danger label={t('wallet.forget', 'Remove from this phone')} onPress={forget} right={null} />
        </>)}

        {page === 'keys' && <KeysPage c={c} t={t} asset={asset} pub={pub} copy={copy} secret={secret} setSecret={setSecret} />}

        {page === 'phrase' && (<>
          <Text style={[st.p, { color: c.textSecondary }]}>{t('wallet.phraseWhich', 'Which words?')}</Text>
          <MenuRow c={c} icon="grid" label={t('wallet.phrase12', '12 words')} value={t('wallet.phrase12Hint', 'Your key set — every wallet here and your encrypted rooms. Shown in Encryption.')} onPress={onPhrase12} />
          <MenuRow c={c} icon="hash" label={t('wallet.phrase25', '25 words')} value={t('wallet.phrase25Hint', 'This {{coin}} wallet only — for Feather, the Monero GUI or Wownero’s wallet', { coin: ch.name })} onPress={() => go('seed25')} />
        </>)}

        {page === 'seed25' && (secret ? (<>
          <WordGrid c={c} words={secret.split(' ')} />
          <Pressable onPress={() => copy(secret)} style={[st.btn, { borderColor: c.border, alignSelf: 'flex-start' }]} accessibilityRole="button">
            <Feather name="copy" size={15} color={c.textPrimary} /><Text style={[st.btnTxt, { color: c.textPrimary }]}>{t('common.copy', 'Copy')}</Text>
          </Pressable>
          <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.restoreHeight', 'When a wallet asks for a restore height, pick a date before your first payment here — earlier is always safe, just slower.')}</Text>
        </>) : (
          <SecretGate c={c} t={t} title={t('wallet.showSeedTitle', 'Show the 25 words?')} body={t('wallet.showSeedBody', 'Anyone who sees them can take what is in this wallet. Make sure no one is looking.')} cta={t('wallet.show', 'Show')}
            onOpen={async () => setSecret(await W.legacySeedOf(asset.chain))} />
        ))}

        {page === 'sets' && (<>
          {sets.map(k => (
            <MenuRow key={k.id} c={c} icon={k.main ? 'shield' : 'key'} label={k.name} value={k.main ? t('wallet.setMain', 'Your recovery phrase') : t('wallet.setOther', 'Its own 12 words')}
              right={k.id === activeId ? <Feather name="check" size={18} color={c.accent} /> : null}
              onPress={async () => { await K.setActiveSet(k.id); setActiveId(k.id); onClose(); }} />
          ))}
          <MenuRow c={c} icon="settings" label={t('wallet.manageSets', 'New key set, rename, remove…')} value={t('wallet.manageSetsHint', 'Settings → Encryption → Key sets')} onPress={onManageSets} />
          <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.setsNote', 'Each key set is its own wallets — other addresses, other funds. Switching changes what this tab shows; nothing moves.')}</Text>
        </>)}

        {page === 'nodes' && <NodesPage c={c} t={t} />}
        {page === 'rescan' && <RescanPage c={c} t={t} net={asset.chain} onDone={onClose} />}
      </ScrollView>
    </BottomSheet>
  );
}

/**
 * Round 101: Monero's scan from an earlier day; round 102: Wownero too, and from a BLOCK — with the
 * chain's height now shown, so a number from another wallet ("restore height") can be typed in.
 */
/**
 * Round 105: "Test the connection" — how each node your host uses answers, and how fast. Round 106:
 * also the real scan path near the top (the host fetches as a scan does) and this device's scan of
 * those blocks, timed — and "Copy the report" to send it on.
 */
function NodeTest({ c, t, net }) {
  const [res, setRes] = useState(null);   // null · 'busy' · report · { error }
  const run = async () => {
    setRes('busy');
    try { setRes(await testChain(net)); } catch (e) {
      setRes({ error: e?.code === 'no_host' ? t('wallet.xmr.testNeedsHost', 'Testing needs your Vexyline host connected.') : String(e?.message || e) });
    }
  };
  const lines = res && res !== 'busy' && !res.error ? testLines(res, t) : [];
  const copy = () => {
    // eslint-disable-next-line global-require
    require('expo-clipboard').setStringAsync(JSON.stringify({ net, at: new Date().toISOString(), ...res }, null, 1)).catch(() => {});
    notify({ kind: 'ok', icon: 'copy', text: t('wallet.xmr.reportCopied', 'Report copied') });
  };
  return (
    <View style={{ gap: 4 }}>
      <MenuRow c={c} icon="activity" label={t('wallet.xmr.test', 'Test the connection')} value={res === 'busy' ? t('wallet.xmr.testing2', 'Testing each node and the scan path… (up to two minutes)') : t('wallet.xmr.testHint', 'How each node your host uses answers, and how fast')} onPress={res === 'busy' ? undefined : run} />
      {lines.map((l, i) => <Text key={i} style={[st.small, { color: l.bad ? c.warning : c.textSecondary }]} selectable>{l.text}</Text>)}
      {lines.length > 0 && <MenuRow c={c} icon="copy" label={t('wallet.xmr.copyReport', 'Copy the report')} onPress={copy} />}
      {!!res?.error && <Text style={[st.small, { color: c.warning }]}>{res.error}</Text>}
    </View>
  );
}

/**
 * Round 110 — "still 0 wow after all scanning": paste the payment's transaction ID; this device says
 * whether it is yours (with your view key — nothing leaves the phone), its amount and block, and
 * scans from that block.
 */
function CheckPayment({ c, t, net, onScan }) {
  const [id, setId] = useState('');
  const [res, setRes] = useState(null);   // null · 'busy' · result · { error }
  const ok = /^[0-9a-fA-F]{64}$/.test(id.trim());
  const coin = net === 'wow' ? 'WOW' : 'XMR';
  const dec = net === 'wow' ? 11 : 12;
  const run = async () => {
    setRes('busy');
    try { setRes(await checkReceived(net, id)); } catch (e) {
      setRes({ error: e?.code === 'not_found' ? t('wallet.check.notFound', 'The node does not know this transaction — check the ID (and that it is a {{coin}} one).', { coin }) : e?.code === 'no_host' ? t('wallet.xmr.testNeedsHost', 'Testing needs your Vexyline host connected.') : String(e?.message || e) });
    }
  };
  const amount = (u) => fmtAmount(u, dec, 8);
  const r = res && res !== 'busy' && !res.error ? res : null;
  return (
    <View style={{ gap: 6 }}>
      <Text style={[st.label, { color: c.textSecondary, marginTop: 6 }]}>{t('wallet.check.title', 'Check a payment')}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={id} onChangeText={(v) => { setId(v); setRes(null); }} placeholder={t('wallet.check.hint', 'Its transaction ID')} placeholderTextColor={c.textGhost} autoCapitalize="none" autoCorrect={false}
          style={[st.input, { flex: 1, color: c.textPrimary, borderColor: c.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, backgroundColor: c.bgElevated }]} accessibilityLabel={t('wallet.check.title', 'Check a payment')} />
        <Pressable onPress={ok && res !== 'busy' ? run : undefined} style={[st.btn, { borderColor: ok ? c.accent : c.border, backgroundColor: ok ? c.accent : c.bgElevated }]} accessibilityRole="button" accessibilityState={{ disabled: !ok }}>
          <Text style={[st.btnTxt, { color: ok ? c.bgBase : c.textGhost }]}>{res === 'busy' ? t('wallet.check.checking', 'Checking…') : t('wallet.check.go', 'Check')}</Text>
        </Pressable>
      </View>
      {!!res?.error && <Text style={[st.small, { color: c.warning }]}>{res.error}</Text>}
      {!!r && (r.mine.length ? (<>
        <Text style={[st.small, { color: c.accent }]} selectable>
          {t('wallet.check.yours', 'Yours: {{amount}} {{coin}} — {{where}}.', { amount: amount(r.total), coin, where: r.inPool ? t('wallet.check.inPool', 'not in a block yet') : t('wallet.check.inBlock', 'in block {{h}}', { h: Number(r.height).toLocaleString() }) })}
          {' '}{r.mine.map(o => (o.mine ? t('wallet.check.toSub', 'Output {{i}} to your address #{{j}}.', { i: o.i, j: o.mine }) : t('wallet.check.toMain', 'Output {{i}} to your main address.', { i: o.i }))).join(' ')}
        </Text>
        {r.height != null && <MenuRow c={c} icon="rotate-ccw" label={t('wallet.check.scanThere', 'Scan from that block')} value={t('wallet.check.scanThereHint', 'Block {{h}} — the balance fills in as it goes', { h: Number(r.height).toLocaleString() })} onPress={() => onScan({ height: Math.max(1, Number(r.height) - 1) })} />}
      </>) : (
        <Text style={[st.small, { color: c.warning }]} selectable>
          {t('wallet.check.notYours', 'Not to this wallet: none of its {{n}} outputs are for your main address or your first {{m}} addresses. Was it sent to an address of another key set (Settings → Encryption), or to another wallet?', { n: r.outputsCount, m: 50 })}
          {r.outputs.some(o => o.tag === 'ours') ? ` ${t('wallet.check.tagNote', '(A view tag matched — send this line to support.)')}` : ''}
        </Text>
      ))}
    </View>
  );
}

function RescanPage({ c, t, net = 'xmr', onDone }) {
  const [date, setDate] = useState('');
  const [height, setHeight] = useState('');
  const [top, setTop] = useState(undefined);   // undefined: asking · null: unknown
  useEffect(() => { let live = true; chainTop(net).then(x => { if (live) setTop(x?.height ?? null); }, () => { if (live) setTop(null); }); return () => { live = false; }; }, [net]);
  const dayOk = /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) && !Number.isNaN(Date.parse(date.trim())) && Date.parse(date.trim()) < Date.now();
  const h = /^\d{1,9}$/.test(height.trim()) ? Number(height.trim()) : null;
  const hOk = h != null && (top == null || h <= top);
  const go = (when) => { rescanFrom(when, net).catch(() => {}); notify({ kind: 'ok', icon: 'rotate-ccw', text: t('wallet.xmr.rescanStarted', 'Scanning again — the balance fills in as it goes.') }); onDone(); };
  const ago = (days) => Date.now() - days * 86400e3;
  const perYear = net === 'wow' ? '105,000' : '260,000';
  const field = (value, set, ph, label, ok, onGo, kb) => (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <TextInput value={value} onChangeText={set} placeholder={ph} placeholderTextColor={c.textGhost} autoCapitalize="none" autoCorrect={false} keyboardType={kb}
        style={[st.input, { flex: 1, color: c.textPrimary, borderColor: c.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, backgroundColor: c.bgElevated }]} accessibilityLabel={label} />
      <Pressable onPress={ok ? onGo : undefined} style={[st.btn, { borderColor: ok ? c.accent : c.border, backgroundColor: ok ? c.accent : c.bgElevated }]} accessibilityRole="button" accessibilityState={{ disabled: !ok }}>
        <Text style={[st.btnTxt, { color: ok ? c.bgBase : c.textGhost }]}>{t('wallet.xmr.scan', 'Scan')}</Text>
      </Pressable>
    </View>
  );
  return (<>
    <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.xmr.rescanBody2', 'Your device reads every block from there with your view key. Further back takes longer (a year is about {{n}} blocks).', { n: perYear })}</Text>
    <Text style={[st.small, { color: c.textSecondary }]}>{top === undefined ? t('wallet.xmr.topAsking', 'Asking for the chain’s height…') : top == null ? t('wallet.xmr.topUnknown', 'The chain’s height could not be read now.') : t('wallet.xmr.topNow', 'The chain is at block {{h}} now.', { h: top.toLocaleString() })}</Text>
    <NodeTest c={c} t={t} net={net} />
    <CheckPayment c={c} t={t} net={net} onScan={go} />
    <MenuRow c={c} icon="calendar" label={t('wallet.xmr.month', 'The last month')} onPress={() => go(ago(31))} />
    <MenuRow c={c} icon="calendar" label={t('wallet.xmr.halfYear', 'The last 6 months')} onPress={() => go(ago(183))} />
    <MenuRow c={c} icon="calendar" label={t('wallet.xmr.year', 'The last year')} onPress={() => go(ago(366))} />
    <Text style={[st.label, { color: c.textSecondary, marginTop: 6 }]}>{t('wallet.xmr.fromBlock', 'From a block')}</Text>
    {/* Round 105: the box starts empty with a plain hint (a number there looked like a value). */}
    {field(height, setHeight, t('wallet.xmr.blockHint', 'Block number'), t('wallet.xmr.fromBlock', 'From a block'), hOk, () => go({ height: h }), 'number-pad')}
    {!!top && <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
      {[100, 1000, 5000].map(n => (
        <Pressable key={n} onPress={() => setHeight(String(Math.max(1, top - n)))} style={[st.btn, { borderColor: c.border, paddingVertical: 6 }]} accessibilityRole="button">
          <Text style={[st.small, { color: c.textSecondary }]}>{t('wallet.xmr.lastN', 'Last {{n}} blocks', { n: n.toLocaleString() })}</Text>
        </Pressable>
      ))}
    </View>}
    <Text style={[st.label, { color: c.textSecondary, marginTop: 6 }]}>{t('wallet.xmr.fromDay', 'From a day')}</Text>
    {field(date, setDate, '2024-05-01', t('wallet.xmr.fromDay', 'From a day'), dayOk, () => go(Date.parse(date.trim())))}
  </>);
}

function KeyLine({ c, k, v, copy, t }) {
  return (
    <Pressable onPress={() => copy(v)} style={[st.addrBox, { borderColor: c.border, backgroundColor: c.bgElevated, gap: 4 }]} accessibilityRole="button" accessibilityLabel={t('wallet.copyX', 'Copy: {{what}}', { what: k })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[st.label, { color: c.textGhost }]}>{k}</Text><Feather name="copy" size={13} color={c.textGhost} />
      </View>
      <Text selectable style={[st.mono, { color: c.textPrimary }]}>{v}</Text>
    </Pressable>
  );
}

function KeysPage({ c, t, asset, pub, copy, secret, setSecret }) {
  const cryptonote = asset.chain === 'xmr' || asset.chain === 'wow';
  if (!cryptonote) {
    // Round 116: only the coin you are on ("when Bitcoin is selected it should only show Bitcoin"),
    // and no explanations beyond one line.
    const k = pub[asset.chain] || {};
    return (<>
      <KeyLine c={c} t={t} copy={copy} k={t('wallet.address', 'Address')} v={addressOf(asset, pub)} />
      {!!k.xpub && (<>
        <KeyLine c={c} t={t} copy={copy} k="zpub" v={k.zpub} />
        <KeyLine c={c} t={t} copy={copy} k="xpub" v={k.xpub} />
        {!!k.descriptor && <KeyLine c={c} t={t} copy={copy} k={t('wallet.descriptorShort', 'Descriptor')} v={k.descriptor} />}
        <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.xpubShort', 'zpub and xpub show every payment of this account ({{path}}). They cannot spend.', { path: k.path })}</Text>
      </>)}
    </>);
  }
  const k = pub[asset.chain];
  return (<>
    <KeyLine c={c} t={t} copy={copy} k={t('wallet.primaryAddress', 'Primary address')} v={k.address} />
    <KeyLine c={c} t={t} copy={copy} k={t('wallet.pubSpend', 'Public spend key')} v={k.pubSpend} />
    <KeyLine c={c} t={t} copy={copy} k={t('wallet.pubView', 'Public view key')} v={k.pubView} />
    <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.pubNote', 'Public keys are safe to share — they make the address, they cannot spend. The PRIVATE view key lets a view-only wallet see what comes in (never spend):')}</Text>
    {secret ? <KeyLine c={c} t={t} copy={copy} k={t('wallet.privView', 'Private view key')} v={secret} /> : (
      <SecretGate c={c} t={t} icon="eye" focus={false} title={t('wallet.showViewKey', 'Show the private view key?')} body={t('wallet.showViewKeyBody', 'Whoever has it sees every payment into this wallet. It cannot move funds.')} cta={t('wallet.show', 'Show')}
        onOpen={async () => setSecret(await W.viewKeyOf(asset.chain))} />
    )}
  </>);
}

const NODE_CHAINS = ['sol', 'eth', 'bsc', 'xmr', 'wow'];
/** Why your own node did not answer, in words. Pure — tested. */
export function ownWhy(e, t) {
  const s = String(e || '');
  if (s === 'no_host') return t('wallet.nodeWhyNoHost', 'in a browser it is asked through your host — connect to it first');
  if (/private network|not found|login/i.test(s)) return s.replace(/\.$/, '');
  if (/node_http_(\d+)/.test(s)) return t('wallet.nodeWhyHttp', 'it answered HTTP {{code}}', { code: s.match(/node_http_(\d+)/)[1] });
  if (/Failed to fetch|Network request failed|NetworkError|unreachable|timeout/i.test(s)) return t('wallet.nodeWhyNet', 'it could not be reached');
  return s.replace(/\.$/, '') || t('wallet.nodeWhyNet', 'it could not be reached');
}
function NodesPage({ c, t }) {
  const [, force] = useState(0);
  const [adding, setAdding] = useState(false);
  useEffect(() => { loadEvmNets().then(() => force(x => x + 1)); return onEvmNets(() => force(x => x + 1)); }, []);
  const chains = [...NODE_CHAINS, ...customNets().map(n => n.id)];
  const [state, setState] = useState({});     // chain → { ok, height, node } | 'checking'
  const [edit, setEdit] = useState(null);     // chain
  const [url, setUrl] = useState('');
  // Round 107: your own Monero / Wownero node is checked on its own (through your host on the web —
  // a page cannot ask it), and the row says so — it used to show the default that answered instead.
  const check = (ch) => {
    setState(s => ({ ...s, [ch]: 'checking' }));
    const own = myNodes(ch)[0];
    const p = (ch === 'xmr' || ch === 'wow') && own
      ? checkOwnNode(ch, own).then(m => m.ok ? { ok: true, height: m.height, node: own, mine: m } : checkNetwork(ch, { defaultsOnly: true }).then(r => ({ ...r, mine: m })))
      : checkNetwork(ch);
    p.then(r => setState(s => ({ ...s, [ch]: r })));
  };
  useEffect(() => { Promise.all([loadNodes(), loadEvmNets()]).then(() => { force(x => x + 1); [...NODE_CHAINS, ...customNets().map(n => n.id)].forEach(check); }); }, []);
  const save = async (ch, v) => { await setMyNode(ch, v); setEdit(null); force(x => x + 1); check(ch); };
  return (<>
    {chains.map(ch => {
      const r = state[ch];
      const mine = myNodes(ch)[0];
      const node = (r && r !== 'checking' && r.node) || nodesOf(ch)[0];
      let host = node; try { host = new URL(node).host; } catch { /* as is */ }
      const ownFailed = r && r !== 'checking' && r.mine && !r.mine.ok;
      let ownHost = mine; try { ownHost = new URL(mine).host; } catch { /* as is */ }
      const dot = r === 'checking' || !r ? c.textGhost : ownFailed ? c.warning || c.danger : r.ok ? c.accent : c.danger;
      return (
        <View key={ch} style={{ gap: 6 }}>
          <MenuRow c={c} icon="server" label={netName(ch)}
            value={`${mine ? t('wallet.nodeMine', 'Your node') : t('wallet.nodeDefault', 'Default')} · ${host}${r && r !== 'checking' ? (r.ok ? ` · #${r.height?.toLocaleString?.() ?? r.height}` : ` · ${t('wallet.nodeDown', 'not reachable')}`) : ''}`}
            right={<View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: dot }} />}
            onPress={() => { setEdit(edit === ch ? null : ch); setUrl(mine || ''); }} />
          {ownFailed && (
            <Text style={[st.small, { color: c.danger, paddingHorizontal: 4 }]}>
              {t('wallet.nodeMineFailed', 'Your node {{node}} did not answer ({{why}}) — the default is used meanwhile.', { node: ownHost, why: ownWhy(r.mine.error, t) })}
            </Text>
          )}
          {edit === ch && (
            <View style={{ gap: 8, paddingHorizontal: 4 }}>
              <View style={[st.inputRow, { borderColor: url && !nodeUrlOk(url) ? c.danger : c.border, backgroundColor: c.bgElevated }]}>
                <TextInput value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder={ch === 'xmr' ? 'http://my-node:18081' : ch === 'wow' ? 'http://my-node:34568' : 'https://…'} placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary }]} />
              </View>
              {(ch === 'xmr' || ch === 'wow') && <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.nodeHintCn', "The node's RPC address with its port — {{eg}}. It is checked when you save; the line above says if it answered.", { eg: ch === 'xmr' ? 'http://node.example.com:18089' : 'http://node.example.com:34568' })}</Text>}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable onPress={nodeUrlOk(url) ? () => save(ch, url) : undefined} style={[st.btn, { backgroundColor: nodeUrlOk(url) ? c.accent : c.bgElevated, borderColor: nodeUrlOk(url) ? c.accent : c.border }]} accessibilityRole="button">
                  <Text style={[st.btnTxt, { color: nodeUrlOk(url) ? c.bgBase : c.textGhost }]}>{t('wallet.useNode', 'Use my node')}</Text>
                </Pressable>
                {!!mine && <Pressable onPress={() => save(ch, null)} style={[st.btn, { borderColor: c.border }]} accessibilityRole="button"><Text style={[st.btnTxt, { color: c.textPrimary }]}>{t('wallet.nodeReset', 'Back to default')}</Text></Pressable>}
                {/^evm\d+$/.test(ch) && <Pressable onPress={() => removeEvmNet(ch)} style={[st.btn, { borderColor: c.border }]} accessibilityRole="button"><Feather name="trash-2" size={14} color={c.danger} /><Text style={[st.btnTxt, { color: c.danger }]}>{t('wallet.removeNet', 'Remove network')}</Text></Pressable>}
              </View>
              {isEvmChain(ch) && <ExplorerApi c={c} t={t} chain={ch} />}
            </View>
          )}
        </View>
      );
    })}
    {adding ? <AddNetwork c={c} t={t} onDone={() => setAdding(false)} />
      : <MenuRow c={c} icon="plus" label={t('wallet.addNet', 'Add a network')} value={t('wallet.addNetHint', 'Any EVM network: its node, chain ID and coin')} onPress={() => setAdding(true)} />}
    <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.nodesNote', 'A node sees your IP address and which addresses you ask about — your own node sees only you. Your node goes first; the defaults stay as a fallback. In a browser, a node must allow web pages to ask it (CORS) — most Monero nodes do not, the app has no such limit.')}</Text>
  </>);
}

/** Round 101: where ETH / BNB activity comes from (an Etherscan-compatible API with your key). */
function ExplorerApi({ c, t, chain }) {
  const [v, setV] = useState('');
  const [saved, setSaved] = useState(null);
  useEffect(() => { loadExplorerApis().then(() => { const x = explorerApiOf(chain) || ''; setV(x); setSaved(x); }); }, [chain]);
  const ok = !v || explorerApiOk(v);
  return (
    <View style={{ gap: 6, marginTop: 6 }}>
      <Text style={[st.label, { color: c.textSecondary }]}>{t('wallet.activitySource', 'Activity of {{coin}} (an explorer’s API)', { coin: netName(chain) })}</Text>
      <View style={[st.inputRow, { borderColor: ok ? c.border : c.danger, backgroundColor: c.bgElevated }]}>
        <TextInput value={v} onChangeText={setV} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder={chain === 'bsc' ? 'https://api.etherscan.io/v2/api?chainid=56&apikey=…' : 'https://…?apikey=…'} placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary }]} />
      </View>
      {v !== saved && ok && (
        <Pressable onPress={async () => { await setExplorerApi(chain, v); setSaved(v); notify({ kind: 'ok', icon: 'check', text: t('common.saved', 'Saved') }); }} style={[st.btn, { borderColor: c.accent, alignSelf: 'flex-start' }]} accessibilityRole="button">
          <Text style={[st.btnTxt, { color: c.accent }]}>{t('common.save', 'Save')}</Text>
        </Pressable>
      )}
      <Text style={[st.small, { color: c.textGhost }]}>{chain === 'eth' ? t('wallet.activitySourceEth', 'Ethereum works without one (Blockscout). Any Etherscan-compatible address with your key replaces it.') : t('wallet.activitySourceOther', 'A coin received leaves nothing a node can list — an explorer’s index does. Paste an Etherscan-compatible address with your key (for BNB, Etherscan’s paid plan or BSCTrace). It stays on this phone.')}</Text>
    </View>
  );
}

/** MetaMask's five fields; the chain ID is asked from the node before saving. */
function AddNetwork({ c, t, onDone }) {
  const [f, setF] = useState({ name: '', rpc: '', chainId: '', symbol: '', explorer: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const field = (k, label, ph, extra = {}) => (
    <View style={{ gap: 4 }}>
      <Text style={[st.label, { color: c.textSecondary }]}>{label}</Text>
      <View style={[st.inputRow, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
        <TextInput value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} placeholder={ph} placeholderTextColor={c.textGhost} autoCapitalize="none" autoCorrect={false} style={[st.input, { color: c.textPrimary }]} {...extra} />
      </View>
    </View>
  );
  const ERR = {
    name: t('wallet.net.eName', 'Give it a name.'), rpc: t('wallet.net.eRpc', 'The node address must start with https:// or http://.'),
    chainId: t('wallet.net.eId', 'The chain ID is a whole number.'), exists: t('wallet.net.eExists', 'That network is already here.'),
    symbol: t('wallet.net.eSym', 'The coin symbol: up to 10 letters or digits.'), explorer: t('wallet.net.eEx', 'The explorer address must start with https://.'),
    mismatch: t('wallet.net.eMismatch', 'That node answers for another chain ID — check both.'), unreachable: t('wallet.net.eDown', 'The node did not answer.'),
  };
  const save = async () => {
    setBusy(true); setMsg(null);
    const r = await addEvmNet(f);
    setBusy(false);
    if (r.ok) { notify({ kind: 'ok', icon: 'check', text: t('wallet.net.added', '{{name}} added', { name: r.net.name }) }); onDone(); }
    else setMsg(ERR[r.error] || r.error);
  };
  return (
    <View style={{ gap: 10, paddingVertical: 4 }}>
      {field('name', t('wallet.net.name', 'Network name'), 'Polygon')}
      {field('rpc', t('wallet.net.rpc', 'Node address (RPC)'), 'https://…', { keyboardType: 'url' })}
      {field('chainId', t('wallet.net.chainId', 'Chain ID'), '137', { keyboardType: 'number-pad' })}
      {field('symbol', t('wallet.net.symbol', 'Coin symbol'), 'POL', { autoCapitalize: 'characters' })}
      {field('explorer', t('wallet.net.explorer', 'Explorer (optional)'), 'https://…', { keyboardType: 'url' })}
      {!!msg && <Text style={[st.small, { color: c.danger }]}>{msg}</Text>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={busy ? undefined : save} style={[st.btn, { backgroundColor: c.accent, borderColor: c.accent }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={[st.btnTxt, { color: c.bgBase }]}>{t('wallet.net.save', 'Add network')}</Text>}
        </Pressable>
        <Pressable onPress={onDone} style={[st.btn, { borderColor: c.border }]} accessibilityRole="button"><Text style={[st.btnTxt, { color: c.textPrimary }]}>{t('common.cancel', 'Cancel')}</Text></Pressable>
      </View>
      <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.net.note', 'Add only networks you trust: the node you enter sees your address and can show wrong balances. Your keys never leave this phone.')}</Text>
    </View>
  );
}

// ── + : networks and tokens ──
export function AddSheet({ c, t, shownIds, onClose, onAdded, initialQuery = '' }) {
  const [q, setQ] = useState(initialQuery);
  const [custom, setCustom] = useState(null);   // { chain, address, symbol }
  const [busy, setBusy] = useState(false);
  const offer = useMemo(() => searchAssets(q, offerable()).filter(a => !shownIds.includes(a.id)), [q, shownIds]);
  const add = async (a) => { await addAsset(a); onAdded(a); };
  const addCustom = async () => {
    const { chain, address, symbol } = custom;
    setBusy(true);
    try {
      const decimals = chain === 'sol' ? await mintDecimals(address.trim()) : await tokenDecimals(nodesOf(chain), address.trim());
      if (decimals == null || !Number.isFinite(decimals)) throw new Error('not_a_token');
      await add(customToken({ chain, address: address.trim(), symbol, decimals }));
    } catch (e) {
      notify({ kind: 'error', icon: 'alert-triangle', text: t('wallet.tokenNotFound', 'No token at that address on {{net}} ({{why}})', { net: netName(chain), why: String(e?.message || e).slice(0, 60) }) });
    } finally { setBusy(false); }
  };
  const addrOk = custom && (custom.chain === 'sol' ? checkSolAddress(custom.address.trim()) : checkEvmAddress(custom.address.trim()));
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.8} eager avoidKeyboard header={<SheetHead c={c} t={t} title={custom ? t('wallet.customToken', 'Your own token') : t('wallet.addTitle', 'Add a coin or token')} onBack={custom ? () => setCustom(null) : null} />}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {!custom ? (<>
          <View style={[st.inputRow, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
            <Feather name="search" size={16} color={c.textGhost} />
            <TextInput value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} placeholder={t('wallet.searchAdd', 'USDC, Ethereum, BNB…')} placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary }]} />
          </View>
          {offer.map(a => (
            <Pressable key={a.id} onPress={() => add(a)} style={({ pressed }) => [st.menuRow, { borderColor: c.border, backgroundColor: c.bgElevated }, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <CoinMark asset={a} size={30} c={c} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 15, color: c.textPrimary, fontWeight: '600' }} numberOfLines={1}>{a.kind === 'coin' ? a.name : a.symbol}</Text>
                <Text style={{ fontSize: 12, color: c.textGhost }} numberOfLines={1}>{a.kind === 'coin' ? t('wallet.aNetwork', 'Network · {{coin}}', { coin: a.symbol }) : t('wallet.onNet', '{{name}} on {{net}}', { name: a.name, net: netName(a.chain) })}</Text>
              </View>
              <Feather name="plus" size={18} color={c.accent} />
            </Pressable>
          ))}
          {!offer.length && <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.nothingToAdd', 'Nothing more by that name — add it by its address:')}</Text>}
          <MenuRow c={c} icon="plus-circle" label={t('wallet.customToken', 'Your own token')} value={t('wallet.customTokenHint', 'Any token on Solana, Ethereum or BNB Smart Chain, by its address')} onPress={() => setCustom({ chain: 'sol', address: '', symbol: '' })} />
        </>) : (<>
          <Text style={[st.label, { color: c.textSecondary }]}>{t('wallet.network', 'Network')}</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {['sol', 'eth', 'bsc', ...customNets().map(n => n.id)].map(ch => (
              <Pressable key={ch} onPress={() => setCustom({ ...custom, chain: ch })} style={[st.btn, { borderColor: custom.chain === ch ? c.accent : c.border, backgroundColor: custom.chain === ch ? c.accentMuted : 'transparent' }]} accessibilityRole="button" accessibilityState={{ selected: custom.chain === ch }}>
                <CoinMark chain={ch} size={18} c={c} /><Text style={[st.btnTxt, { color: c.textPrimary }]}>{netName(ch)}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[st.label, { color: c.textSecondary }]}>{custom.chain === 'sol' ? t('wallet.mintAddress', 'Mint address') : t('wallet.contractAddress', 'Contract address')}</Text>
          <View style={[st.inputRow, { borderColor: custom.address && !addrOk ? c.danger : c.border, backgroundColor: c.bgElevated }]}>
            <TextInput value={custom.address} onChangeText={(v) => setCustom({ ...custom, address: v })} autoCapitalize="none" autoCorrect={false} placeholder={custom.chain === 'sol' ? 'EPjF…' : '0x…'} placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary }]} />
          </View>
          <Text style={[st.label, { color: c.textSecondary }]}>{t('wallet.tokenSymbol', 'Its symbol')}</Text>
          <View style={[st.inputRow, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
            <TextInput value={custom.symbol} onChangeText={(v) => setCustom({ ...custom, symbol: v.slice(0, 10) })} autoCapitalize="characters" autoCorrect={false} placeholder="TOKEN" placeholderTextColor={c.textGhost} style={[st.input, { color: c.textPrimary }]} />
          </View>
          <Text style={[st.small, { color: c.textGhost }]}>{t('wallet.customNote', 'Its decimals are read from the network. Anyone can make a token with any name — add only addresses you got from the token’s own makers.')}</Text>
          <Pressable onPress={addrOk && custom.symbol && !busy ? addCustom : undefined} style={[st.btn, st.wide, { backgroundColor: addrOk && custom.symbol ? c.accent : c.bgElevated, borderColor: addrOk && custom.symbol ? c.accent : c.border }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={[st.btnTxt, { color: addrOk && custom.symbol ? c.bgBase : c.textGhost }]}>{t('wallet.addToken', 'Add the token')}</Text>}
          </Pressable>
        </>)}
      </ScrollView>
    </BottomSheet>
  );
}

// ── Type 12 words (a phone with no key set yet) ──
export function EnterWordsSheet({ c, t, onClose }) {
  const [text, setText] = useState('');
  const ok = wordsValid(text);
  const save = async () => {
    try { await K.importKeySet(text); notify({ kind: 'ok', icon: 'check', text: t('wallet.ready', 'Your wallets are ready') }); onClose(); } catch { /* checked above */ }
  };
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.7} eager avoidKeyboard header={<SheetHead c={c} t={t} title={t('wallet.useWords', 'Use my 12 words')} />}>
      <View style={{ padding: 16, gap: 10 }}>
        <TextInput value={text} onChangeText={setText} multiline autoCapitalize="none" autoCorrect={false} spellCheck={false}
          placeholder={t('e2e.enterPlaceholder', 'The 12 words, in order, with spaces')} placeholderTextColor={c.textGhost}
          style={[st.wordsInput, { color: c.textPrimary, borderColor: ok ? c.accent : c.border, backgroundColor: c.bgElevated }]} />
        <Text style={[st.small, { color: ok ? c.accent : c.textGhost }]}>{ok ? t('e2e.phraseLooksRight', 'The phrase looks right') : t('wallet.wordsHint', 'Your recovery phrase from Settings → Privacy and security → Encryption.')}</Text>
        <Pressable onPress={ok ? save : undefined} style={[st.btn, st.wide, { backgroundColor: ok ? c.accent : c.bgElevated, borderColor: ok ? c.accent : c.border }]} accessibilityRole="button" accessibilityState={{ disabled: !ok }}>
          <Text style={[st.btnTxt, { color: ok ? c.bgBase : c.textGhost }]}>{t('wallet.openWallets', 'Open my wallets')}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

