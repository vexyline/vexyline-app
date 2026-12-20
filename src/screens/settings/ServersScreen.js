/**
 * Settings → Vexyline servers: link this phone to a server (yours at home, or
 * the hosted one), see each one's connection, its devices, add a device, unlink.
 *
 * Linking: paste the PAIRING LINK the server printed (vexyline://pair?…) —
 * the first one makes you its owner; an INVITE LINK to a server someone
 * shared (vexyline://invite?…) — it makes your account there and joins; or
 * an address + handle + password.
 *
 * SERVERS (communities with rooms, roles, invites): listed below the linked
 * ones; each opens a sheet with its members (remove), invites (new link,
 * revoke), a new room, leave. Route params: { open: 'add' } opens the link
 * sheet, { space: serverId } that server's sheet.
 * Everything else lives in services/server (instances, api, connection).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { View, Text, TextInput, Pressable, StyleSheet, Platform, ActivityIndicator, ScrollView } from 'react-native';
import QrCode from '../../components/servers/QrCode';
import QrActions from '../../components/servers/QrActions';
import QrScanner from '../../components/servers/QrScanner';
import { useSelector } from 'react-redux';
import { useRoute } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import Feather from '@expo/vector-icons/Feather';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, Toggle } from '../../components/settings/SettingsPrimitives';
import { setNotebookSync, SYNC_KINDS } from '../../services/server/notebookSync';
import { requestPick } from '../../features/notebook/pickRequest';
import BottomSheet from '../../components/ui/BottomSheet';
import Skeleton from '../../components/ui/Skeleton';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { linkWithPairing, linkWithPassword, joinWithInvite, unlink, useServerStatus, accessToken, connect, signInAgain } from '../../services/server/instances';
import { parsePairLink, parseInviteLink, isInviteLink, normalizeUrl, parseJoinLink, isJoinLink, extractLink } from '../../services/server/pairLink';
import { refreshServers, lookupServer, joinByHandle, requestJoin } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import * as api from '../../services/server/api';
import { thisDeviceName, agentLabel, deviceIcon, flagOf, devicesInOrder } from '../../services/server/deviceName';
import { agoOf } from '../../services/server/projectHistory';
import { notify } from '../../ui/notifyStore';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

const DEVICE_NAME = thisDeviceName();

function StatusDot({ id, c, t, compact = false }) {
  const { status, detail } = useServerStatus(id);
  const color = status === 'online' ? c.online : status === 'connecting' ? c.warning : status === 'signedOut' ? c.danger : c.textGhost;
  const label = {
    online: t('servers.online', 'Connected'),
    connecting: t('servers.connecting', 'Connecting…'),
    offline: t('servers.offline', 'Offline — retrying'),
    signedOut: t('servers.signedOut', 'Signed out — link again'),
    stopped: t('servers.stopped', 'Paused'),
    idle: t('servers.idle', 'Not connected'),
  }[status] || status;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityLabel={label}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      {!compact && <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>{detail && status !== 'online' ? `${label} · ${detail}` : label}</Text>}
    </View>
  );
}

/** Forgot the password: a code to the account's confirmed email, then a new password. */
function Forgot({ url, who, c, t }) {
  const [step, setStep] = useState(0);   // 0 link · 1 code sent
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState(null);
  const base = normalizeUrl(url);
  const input = [st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }];
  if (step === 0) {
    return (
      <Pressable disabled={!base || !who.trim()} onPress={async () => {
        try { await api.forgotPassword(base, who.trim()); setStep(1); setMsg(t('servers.forgotSent', 'If that account has a confirmed email, a code is on its way.')); } catch (e) { setMsg(serverText(e)); }
      }} accessibilityRole="button">
        <Text style={{ color: base && who.trim() ? c.accent : c.textGhost, fontWeight: '700', fontSize: 13 }}>{t('servers.forgot', 'Forgot the password?')}</Text>
        {!!msg && <Text style={[st.hint, { color: c.textSecondary }]}>{msg}</Text>}
      </Pressable>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {!!msg && <Text style={[st.hint, { color: c.textSecondary }]}>{msg}</Text>}
      <TextInput value={code} onChangeText={setCode} placeholder={t('servers.code', 'Code from the email')} placeholderTextColor={c.textGhost} keyboardType="number-pad" maxLength={6} style={input} />
      <TextInput value={pw} onChangeText={setPw} placeholder={t('servers.newPassword', 'New password (8+ characters)')} placeholderTextColor={c.textGhost} secureTextEntry autoCapitalize="none" style={input} />
      <Pressable disabled={code.length !== 6 || pw.length < 8} onPress={async () => {
        try { await api.resetPassword(base, who.trim(), code.trim(), pw); setStep(0); setMsg(t('servers.resetDone', 'Password changed. Sign in with it now.')); } catch (e) { setMsg(serverText(e)); }
      }} accessibilityRole="button">
        <Text style={{ color: code.length === 6 && pw.length >= 8 ? c.accent : c.textGhost, fontWeight: '700' }}>{t('servers.resetPassword', 'Set the new password')}</Text>
      </Pressable>
    </View>
  );
}

/**
 * Link a host, or join a server with an invite. `joinOnly`: opened from
 * Rooms → + → Join a server (round 33 S8) — an INVITE link or its QR code;
 * a host's pairing link is pointed to Settings instead.
 */
export function AddSheet({ onClose, c, t, linked, autoPaste = false, joinOnly = false, initialText = '' }) {
  const [mode, setMode] = useState('link');   // link | password
  // A field focused: the sheet opens FULLY (not stretched by the keyboard) — round 33 H5.
  const [grow, setGrow] = useState(0);
  const growUp = useCallback(() => setGrow(g => g + 1), []);
  const [text, setText] = useState(initialText || '');
  const invite = mode === 'link' ? parseInviteLink(text) : null;
  // A simple join link / "#handle" (round 36 S13): an OPEN server on a host already linked.
  // …or its handle typed as it is (round 49): looked for on every host this phone is linked to.
  const joinLink = mode === 'link' && !invite ? parseJoinLink(text, { bare: joinOnly }) : null;
  const linkedHost = joinLink?.url ? linked.find(x => normalizeUrl(x.url) === joinLink.url) || null : null;
  const [foundHost, setFoundHost] = useState(null);
  const joinHost = joinLink ? (joinLink.url ? linkedHost : foundHost) : null;
  const [joinPreview, setJoinPreview] = useState(null);
  useEffect(() => {
    setJoinPreview(null); setFoundHost(null);
    if (!joinLink) return undefined;
    let live = true;
    const hosts = joinLink.url ? (linkedHost ? [linkedHost] : []) : linked;
    if (!hosts.length) return undefined;
    // Typing: wait a moment before asking the hosts.
    const timer = setTimeout(async () => {
      let lastError = null;
      for (const h of hosts) {
        try {
          const r = await lookupServer(h.id, joinLink.handle);
          if (!live) return;
          if (r) { setFoundHost(h); setJoinPreview(r); return; }
        } catch (e) { lastError = e; }
      }
      if (live) setJoinPreview({ error: hosts.length === 1 && lastError ? serverText(lastError) : t('servers.join.notFound', 'No server #{{handle}} on the hosts this phone is linked to.', { handle: joinLink.handle }) });
    }, joinLink.url ? 0 : 350);
    return () => { live = false; clearTimeout(timer); };
  }, [joinLink?.handle, joinLink?.url, linkedHost?.id, linked.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  const askToJoin = !!joinPreview && !joinPreview.error && !joinPreview.open && !joinPreview.isMember && !joinPreview.banned;
  const [scanning, setScanning] = useState(false);
  const [preview, setPreview] = useState(null);   // { server, instance } of the invite
  useEffect(() => {
    setPreview(null);
    if (!invite) return undefined;
    let live = true;
    api.previewInvite(invite.url, invite.code).then(r => { if (live) setPreview(r); }).catch(e => { if (live) setPreview({ error: serverText(e) }); });
    return () => { live = false; };
  }, [invite?.url, invite?.code]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Already linked to that Vexyline server: joining needs nothing more.
  const known = !!preview?.instance && linked.some(x => x.id === preview.instance.id);
  // Opened from "Join server": an invite link on the clipboard fills in.
  useEffect(() => { if (autoPaste) Clipboard.getStringAsync().then(v => { if (isInviteLink(v) || isJoinLink(extractLink(v))) setText(extractLink(v)); }).catch(() => {}); }, [autoPaste]);
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const link = mode === 'link' && !joinOnly ? parsePairLink(text) : null;
  const hostLinkInJoin = joinOnly && !invite && !!parsePairLink(text)?.code;
  // Paste (round 49): plain text asked for (some phones hand over HTML), the link taken out of what was copied.
  const pasting = useCallback(async () => {
    let v = '';
    try { v = await Clipboard.getStringAsync({ preferredFormat: Clipboard.StringFormat?.PLAIN_TEXT }); } catch { /* */ }
    if (!v) { try { v = await Clipboard.getStringAsync(); } catch { v = ''; } }
    v = extractLink(String(v || '').replace(/<[^>]+>/g, ' '));
    if (v) { setText(v); setError(null); } else notify({ kind: 'info', icon: 'clipboard', text: t('servers.pasteEmpty', 'Nothing to paste — copy the link again, or type it.') });
  }, [t]);
  const ok = joinLink ? (!!joinHost && !!joinPreview && !joinPreview.error && !joinPreview.banned && !joinPreview.isMember && (!!joinPreview.open || askToJoin))
    : invite ? (!!preview?.server && (known || (!!handle.trim() && password.length >= 8)))
    : mode === 'link' ? !!link?.code : !!text.trim() && !!handle.trim() && password.length >= 8;
  const go = async () => {
    if (!ok || busy) return;
    setBusy(true); setError(null);
    try {
      if (joinLink && askToJoin) {
        // Private (round 49): a request its moderators answer.
        await requestJoin(joinHost.id, joinLink.handle);
        notify({ kind: 'ok', icon: 'send', text: t('servers.requestSent', 'Asked to join {{name}}', { name: joinPreview?.name || joinLink.handle }) });
        onClose();
        return;
      }
      if (joinLink) {
        const sv = await joinByHandle(joinHost.id, joinLink.handle);
        notify({ kind: 'ok', icon: 'check', text: t('servers.joined', 'You joined {{name}} — its rooms are in Rooms', { name: sv?.name || joinPreview?.name || '' }) });
        onClose();
        return;
      }
      if (invite) {
        const r = await joinWithInvite(invite, { deviceName: DEVICE_NAME, platform: Platform.OS, handle: handle.trim() || undefined, displayName: displayName.trim() || undefined, password: password || undefined });
        await refreshServers(r.entry.id).catch(() => {});
        notify({ kind: 'ok', icon: 'check', text: t('servers.joined', 'You joined {{name}} — its rooms are in Rooms', { name: preview?.server?.name || invite.server || '' }) });
        onClose();
        return;
      }
      const entry = mode === 'link'
        ? await linkWithPairing(link, { deviceName: DEVICE_NAME, platform: Platform.OS, handle: handle.trim() || undefined, displayName: displayName.trim() || undefined, password: password || undefined })
        : await linkWithPassword(text, handle.trim(), password, { deviceName: DEVICE_NAME, platform: Platform.OS });
      notify({ kind: 'ok', icon: 'check', text: t('servers.linked', 'Linked to {{name}}', { name: entry.name }) });
      onClose();
    } catch (e) { setError(serverText(e)); } finally { setBusy(false); }
  };
  const input = [st.input, { color: c.textPrimary, borderColor: c.border, backgroundColor: c.bgBase }];
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.75} eager expandRequest={grow}>
      <View style={st.pad}>
        <Text style={[st.title, { color: c.textPrimary }]}>{joinOnly ? t('servers.joinTitle', 'Join a server') : t('servers.addHostTitle', 'Link a host, or join with an invite')}</Text>
        {joinOnly && <Text style={[st.hint, { color: hostLinkInJoin ? c.danger : c.textSecondary }]}>{hostLinkInJoin ? t('servers.joinHostLink', 'That is a HOST\'s pairing link, not an invite — link hosts in Settings → Devices and connections.') : t('servers.joinHint2', 'Paste the invite link you were sent, scan its QR code, or type the server\'s handle. Joining also gives you an account on the server\'s host.')}</Text>}
        {!joinOnly && <View style={st.tabs}>
          {[['link', t('servers.byLink', 'Pairing link')], ['password', t('servers.byPassword', 'Address and password')]].map(([id, label]) => (
            <Pressable key={id} onPress={() => { setMode(id); setError(null); }} style={[st.tab, { borderColor: mode === id ? c.accent : c.border, backgroundColor: mode === id ? c.accentMuted : 'transparent' }]}
              accessibilityRole="tab" accessibilityState={{ selected: mode === id }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: mode === id ? c.accent : c.textSecondary }}>{label}</Text>
            </Pressable>
          ))}
        </View>}
        {mode === 'link' ? (<>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput onFocus={growUp} value={text} onChangeText={setText} placeholder={joinOnly ? t('servers.joinPlaceholder', 'Invite link, or a server handle') : t('servers.linkPlaceholder', 'vexyline://pair?… or vexyline://invite?…')} placeholderTextColor={c.textGhost}
              autoCapitalize="none" autoCorrect={false} style={[input, { flex: 1 }]} />
            <Pressable onPress={pasting} style={[st.icon, { borderColor: c.border }]} accessibilityRole="button" accessibilityLabel={t('servers.paste', 'Paste')}>
              <Feather name="clipboard" size={17} color={c.textPrimary} />
            </Pressable>
            <Pressable onPress={() => setScanning(true)} style={[st.icon, { borderColor: c.border }]} accessibilityRole="button" accessibilityLabel={t('servers.scanQr', 'Scan a QR code')}>
              <Feather name="camera" size={17} color={c.textPrimary} />
            </Pressable>
          </View>
          {!!joinLink && (
            <Text style={[st.hint, { color: (!joinHost || joinPreview?.error || joinPreview?.banned || (joinPreview && !joinPreview.open)) ? c.danger : c.textSecondary }]}>
              {joinPreview?.error ? joinPreview.error
                : !joinPreview && (joinLink.url ? !linkedHost : !linked.length) ? t('servers.joinNeedsHost', 'That server lives on a host this phone is not linked to — link it first (Settings → Connections), then open the link again.')
                  : !joinPreview ? t('servers.join.looking', 'Looking for #{{handle}}…', { handle: joinLink.handle })
                    : joinPreview.banned ? t('servers.join.banned', 'You are banned from {{name}}.', { name: joinPreview.name })
                      : joinPreview.isMember ? t('servers.join.already', 'You are already in {{name}}.', { name: joinPreview.name })
                        : joinPreview.open ? t('servers.join.ready', '#{{handle}} · {{name}} — {{n}} member(s). Join?', { handle: joinPreview.handle, name: joinPreview.name, n: joinPreview.members })
                          : t('servers.join.private', '#{{handle}} · {{name}} is private — ask to join; its moderators decide.', { handle: joinPreview.handle, name: joinPreview.name })}
            </Text>
          )}
          {invite ? (<>
            <Text style={[st.hint, { color: preview?.error ? c.danger : c.textSecondary }]}>
              {preview?.error || (preview?.server
                ? t('servers.inviteOk', 'An invite to {{server}} on {{name}}', { server: preview.server.name, name: preview.instance?.name || invite.url })
                : t('servers.inviteChecking', 'Checking the invite…'))}
            </Text>
            {!!preview?.server && !known && (<>
              <Text style={[st.hint, { color: c.textSecondary }]}>{t('servers.inviteAccount', 'You get an account on that host: choose a handle and a password (8+ characters) — you sign in with them on your other devices.')}</Text>
              <TextInput onFocus={growUp} value={handle} onChangeText={setHandle} placeholder={t('servers.handle', 'Handle (e.g. alex)')} placeholderTextColor={c.textGhost} autoCapitalize="none" autoCorrect={false} style={input} />
              <TextInput onFocus={growUp} value={displayName} onChangeText={setDisplayName} placeholder={t('servers.displayName', 'Your name')} placeholderTextColor={c.textGhost} style={input} />
              <TextInput onFocus={growUp} value={password} onChangeText={setPassword} placeholder={t('servers.password', 'Password')} placeholderTextColor={c.textGhost} secureTextEntry autoCapitalize="none" style={input} />
            </>)}
          </>) : joinOnly ? null : (<>
          <Text style={[st.hint, { color: c.textSecondary }]}>
            {link?.code ? t('servers.linkOk', '{{name}} at {{url}}', { name: link.name || t('servers.aHost', 'A host'), url: link.url }) : t('servers.linkHint', 'The host prints it when it starts (and in its terminal as a QR code). The first phone to use it becomes the owner.')}
          </Text>
          {!!link?.code && (<>
            <Text style={[st.hint, { color: c.textSecondary }]}>{t('servers.ownerHint', 'If you are its first user, choose how others see you (optional), and a password to sign in from other devices later (optional, 8+ characters).')}</Text>
            <TextInput onFocus={growUp} value={handle} onChangeText={setHandle} placeholder={t('servers.handle', 'Handle (e.g. alex)')} placeholderTextColor={c.textGhost} autoCapitalize="none" autoCorrect={false} style={input} />
            <TextInput onFocus={growUp} value={displayName} onChangeText={setDisplayName} placeholder={t('servers.displayName', 'Your name')} placeholderTextColor={c.textGhost} style={input} />
            <TextInput onFocus={growUp} value={password} onChangeText={setPassword} placeholder={t('servers.passwordOptional', 'Password (optional)')} placeholderTextColor={c.textGhost} secureTextEntry autoCapitalize="none" style={input} />
          </>)}
          </>)}
        </>) : (<>
          <TextInput onFocus={growUp} value={text} onChangeText={setText} placeholder={t('servers.address', 'Address, e.g. 192.168.1.20:7480')} placeholderTextColor={c.textGhost} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={input} />
          <TextInput onFocus={growUp} value={handle} onChangeText={setHandle} placeholder={t('servers.handleShort', 'Handle')} placeholderTextColor={c.textGhost} autoCapitalize="none" autoCorrect={false} style={input} />
          <TextInput onFocus={growUp} value={password} onChangeText={setPassword} placeholder={t('servers.password', 'Password')} placeholderTextColor={c.textGhost} secureTextEntry autoCapitalize="none" style={input} />
          <Forgot url={text} who={handle} c={c} t={t} />
        </>)}
        {!!error && <Text style={{ color: c.danger, fontSize: 12.5 }}>{error}</Text>}
        <QrScanner visible={scanning} onClose={() => setScanning(false)} t={t} onScan={(r) => { setScanning(false); setMode('link'); setText(r.text); }} />
        <Pressable onPress={go} disabled={!ok || busy} style={[st.btn, { backgroundColor: c.accent, opacity: ok && !busy ? 1 : 0.45 }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800' }}>{askToJoin ? t('servers.askToJoin', 'Ask to join') : invite || joinLink ? t('servers.joinButton', 'Join') : t('servers.link', 'Link')}</Text>}
        </Pressable>
      </View>
    </BottomSheet>
  );
}

/** One server's devices for this account: list, sign one out, add another. */
const devFact = (c) => ({ fontSize: 12.5, lineHeight: 17, color: c.textSecondary });
const platformName = (p) => ({ ios: 'iOS', android: 'Android', web: 'Web', windows: 'Windows', macos: 'macOS', linux: 'Linux' }[String(p || '').toLowerCase()] || p || '—');
// A session's name: an old generic one ("Phone", "Web") gives way to what its browser says it is.
const devName = (d) => (/^(phone|web|browser)$/i.test(String(d.name || '').trim()) && agentLabel(d.agent)) || d.name || '—';
const DEVICES_SHOWN = 6;
const when = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };

function DevicesBlock({ inst, c, t }) {
  const [devices, setDevices] = useState(null);
  const [error, setError] = useState(null);
  const [pairing, setPairing] = useState(null);
  const load = useCallback(async () => {
    try { const r = await api.devices(inst.url, await accessToken(inst.id)); setDevices(r.devices || []); setError(null); }
    catch (e) { setDevices([]); setError(serverText(e)); }
  }, [inst]);
  useEffect(() => { load(); }, [load]);
  const addDevice = async () => {
    try { setPairing(await api.devicePairing(inst.url, await accessToken(inst.id))); } catch (e) { setError(serverText(e)); }
  };
  const [openId, setOpenId] = useState(null);
  const [all, setAll] = useState(false);
  const [signingOut, setSigningOut] = useState(null);   // 'others' | a device id — a spinner until it's done
  // Every device but this one (round 83: sessions that should not be there — one tap).
  const signOutOthers = () => ConfirmDialogService.show({
    title: t('servers.signOutOthersQ', 'Sign out all other devices?'),
    message: t('servers.signOutOthersBody', 'Every device but this one loses access to this host at once. They can sign in again.'),
    confirmLabel: t('servers.signOut', 'Sign out'), destructive: true,
    onConfirm: async () => {
      setSigningOut('others');
      try {
        const tok = await accessToken(inst.id);
        await Promise.all((devices || []).filter(x => !x.current).map(d => api.revokeDevice(inst.url, tok, d.id).catch(() => {})));
        await load();
      } catch (e) { setError(serverText(e)); }
      finally { setSigningOut(null); }
    },
  });
  const signOutDevice = (d) => ConfirmDialogService.show({
    title: t('servers.signOutDevice', 'Sign out {{name}}?', { name: devName(d) }),
    message: t('servers.signOutDeviceBody', 'It loses access to this host at once.'),
    confirmLabel: t('servers.signOut', 'Sign out'), destructive: true,
    onConfirm: async () => {
      setSigningOut(d.id);
      try { await api.revokeDevice(inst.url, await accessToken(inst.id), d.id); await load(); } catch (e) { setError(serverText(e)); }
      finally { setSigningOut(null); }
    },
  });
  return (
    <View style={{ gap: 6 }}>
      {/* Round 162: this one first, then the most recently seen; each row says when it was last seen (a list of
          fourteen "Chrome on Linux" told nothing apart); past six, the rest fold behind "Show N more". */}
      {devices === null ? <Skeleton.Rows rows={2} rowH={36} inset={0} /> : devicesInOrder(devices).slice(0, all ? undefined : DEVICES_SHOWN).map(d => {
        // Tap a device for its details (round 83, asked for): what it is, when it signed in, when it
        // was last seen, its notifications — and Sign out there.
        const open = openId === d.id;
        return (
          <View key={d.id}>
            <Pressable onPress={() => setOpenId(open ? null : d.id)} style={st.devRow} accessibilityRole="button" accessibilityState={{ expanded: open }}>
              <Feather name={deviceIcon(d)} size={16} color={c.textSecondary} />
              <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }} numberOfLines={1}>
                {d.current ? `${devName(d)} · ${Platform.OS === 'web' ? t('servers.thisBrowser', 'this browser') : t('servers.thisDevice', 'this one')}` : devName(d)}
                {d.country ? `  ${flagOf(d.country)}` : ''}
              </Text>
              {!d.current && !!d.lastSeenAt && signingOut !== d.id && <Text style={{ fontSize: 12, color: c.textGhost }} numberOfLines={1}>{agoOf(d.lastSeenAt, t)}</Text>}
              {signingOut === d.id && <ActivityIndicator size="small" color={c.textSecondary} />}
              <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.textGhost} />
            </Pressable>
            {open && (
              <View style={{ paddingLeft: 26, paddingBottom: 8, gap: 3 }}>
                <Text style={devFact(c)}>{t('servers.dev.platform', 'System: {{p}}', { p: platformName(d.platform) })}</Text>
                {!!agentLabel(d.agent) && <Text style={devFact(c)}>{t('servers.dev.agent', 'Browser or app: {{a}}', { a: agentLabel(d.agent) })}</Text>}
                {!!d.ip && <Text style={devFact(c)} selectable>{t('servers.dev.ip', 'Last address: {{ip}}', { ip: d.ip })}</Text>}
                {!!d.country && <Text style={devFact(c)}>{t('servers.dev.country', 'Place: {{flag}} {{cc}}', { flag: flagOf(d.country), cc: d.country })}</Text>}
                <Text style={devFact(c)}>{t('servers.dev.since', 'Signed in: {{d}}', { d: when(d.createdAt) })}</Text>
                <Text style={devFact(c)}>{d.current ? t('servers.dev.now', 'In use now') : t('servers.dev.seen', 'Last seen: {{d}}', { d: d.lastSeenAt ? when(d.lastSeenAt) : t('servers.dev.never', 'never') })}</Text>
                <Text style={devFact(c)}>{d.push === 'on' ? t('servers.dev.pushOn', 'Notifications: on') : d.push === 'failing' ? t('servers.dev.pushFailing', 'Notifications: not reaching it') : t('servers.dev.pushOff', 'Notifications: off')}</Text>
                {!d.current && (
                  <Pressable hitSlop={8} onPress={() => signOutDevice(d)} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginTop: 4 }}>
                    <Text style={{ color: c.danger, fontSize: 13, fontWeight: '700' }}>{t('servers.signOut', 'Sign out')}</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        );
      })}
      {!all && (devices || []).length > DEVICES_SHOWN && (
        <Pressable onPress={() => setAll(true)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}>
          <Feather name="chevron-down" size={14} color={c.accent} />
          <Text style={{ color: c.accent, fontWeight: '700', fontSize: 13.5 }}>{t('servers.devicesMore', 'Show {{n}} more', { n: devices.length - DEVICES_SHOWN })}</Text>
        </Pressable>
      )}
      {(devices || []).filter(d => !d.current).length > 1 && (
        <Pressable onPress={signingOut ? undefined : signOutOthers} disabled={!!signingOut} accessibilityRole="button" accessibilityState={{ busy: signingOut === 'others' }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {signingOut === 'others' && <ActivityIndicator size="small" color={c.danger} />}
          <Text style={{ color: c.danger, fontWeight: '700', fontSize: 13.5, opacity: signingOut === 'others' ? 0.6 : 1 }}>
            {signingOut === 'others' ? t('servers.signingOut', 'Signing out…') : t('servers.signOutOthers', 'Sign out all other devices')}
          </Text>
        </Pressable>
      )}
      {pairing ? (
        <View style={[st.box, { borderColor: c.border, backgroundColor: c.bgBase, alignItems: 'stretch' }]}>
          <Text style={[st.hint, { color: c.textSecondary }]}>{t('servers.pairOtherQr', 'On the other device: Settings → Connections → Link a host → scan this code (or open the link). Works once, for 10 minutes.')}</Text>
          <QrCode value={pairing.link} size={200} />
          <Text selectable numberOfLines={2} style={{ fontSize: 11, color: c.textGhost }}>{pairing.link}</Text>
          <QrActions link={pairing.link} name="vexyline-device-link" title={t('servers.qrTitle', 'Vexyline link')} c={c} t={t} onError={setError} />
        </View>
      ) : error ? (
        // The host can't be reached: no "add a device" it could not answer — a retry instead (round 33 H2).
        <Pressable onPress={() => { setDevices(null); load(); }} accessibilityRole="button"><Text style={{ color: c.accent, fontWeight: '700' }}>{t('common.retry', 'Try again')}</Text></Pressable>
      ) : devices !== null && (
        <Pressable onPress={addDevice} accessibilityRole="button"><Text style={{ color: c.accent, fontWeight: '700' }}>{t('servers.addDevice', 'Add another device')}</Text></Pressable>
      )}
      {!!error && <Text style={{ color: c.danger, fontSize: 12.5 }}>{error}</Text>}
    </View>
  );
}

const KIND_LABELS = (t) => ({
  notes: [t('servers.sync.notes', 'Documents and notes'), 'file-text'],
  media: [t('servers.sync.media', 'Photos, videos, recordings, files'), 'image'],
  apps: [t('servers.sync.apps', 'Apps'), 'box'],
  workflows: [t('servers.sync.workflows', 'Workflows'), 'git-branch'],
  projects: [t('servers.sync.projects', 'Projects (workspaces and their files)'), 'folder'],
  assistants: [t('servers.sync.assistants', 'Your assistants (never their keys)'), 'cpu'],
});

function scopeSummary(scope, t) {
  if (Array.isArray(scope?.ids)) return t('servers.sync.onlyChosenN', 'Only {{n}} chosen entries', { n: scope.ids.length });
  const kinds = Array.isArray(scope?.kinds) ? scope.kinds : SYNC_KINDS;
  const folders = Array.isArray(scope?.folders) ? t('servers.sync.someFolders', '{{n}} folder(s)', { n: scope.folders.length }) : t('servers.sync.allFolders', 'all folders');
  return kinds.length === SYNC_KINDS.length ? t('servers.sync.everything', 'Everything · {{f}}', { f: folders }) : `${kinds.map(k => KIND_LABELS(t)[k][0]).join(', ')} · ${folders}`;
}

/**
 * What this host keeps of your Notebook (round 31 L9): kinds and folders.
 * The host STORES what you sync and its owner can read it — said plainly.
 * Saving starts a sync job (Jobs shows its progress).
 */
function SyncScopeSheet({ inst, onClose, c, t, onError }) {
  const folders = useSelector(st => st.notebook?.folders || EMPTY);
  const sc = inst.syncScope || {};
  const [on, setOn] = useState(!!inst.notebookSync);
  const [kinds, setKinds] = useState(() => new Set(Array.isArray(sc.kinds) ? sc.kinds : ['notes', 'media']));
  const [allFolders, setAllFolders] = useState(!Array.isArray(sc.folders));
  const [chosen, setChosen] = useState(() => new Set(Array.isArray(sc.folders) ? sc.folders : []));
  // Or ONLY entries picked one by one, in the Notebook's selection mode (round 33 H7).
  const [onlyIds, setOnlyIds] = useState(() => (Array.isArray(sc.ids) ? sc.ids : null));
  const navigation = useNavigation();
  const pickInNotebook = () => {
    requestPick({
      title: t('servers.sync.pickTitle', 'What {{name}} keeps', { name: inst.name }),
      initial: onlyIds || [],
      returnTo: 'Settings',
      onDone: (ids) => {
        // Saved at once: the choice is the point of the trip.
        const scope = { kinds: null, folders: null, ids };
        setNotebookSync(inst.id, ids.length > 0, { scope })
          .then(r => notify({ kind: 'ok', icon: 'book', text: t('servers.notebookOn', 'Library syncing — {{n}} item(s) sent', { n: r.sent }) }))
          .catch(e => onError?.(serverText(e)));
      },
    });
    onClose();
    navigation.navigate('Notebook', { screen: 'NotebookMain' });
  };
  const toggle = (set, setSet, k) => setSet(() => { const n = new Set(set); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const save = async () => {
    const scope = { kinds: kinds.size === SYNC_KINDS.length ? null : [...kinds], folders: allFolders ? null : [...chosen], ...(onlyIds ? { ids: onlyIds } : {}) };
    onClose();
    try {
      const r = await setNotebookSync(inst.id, on && kinds.size > 0, { scope });
      if (on && kinds.size) notify({ kind: 'ok', icon: 'book', text: t('servers.notebookOn', 'Library syncing — {{n}} item(s) sent', { n: r.sent }) });
    } catch (e) { onError?.(serverText(e)); }
  };
  const kl = KIND_LABELS(t);
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.85} expandable={false} eager>
      <ScrollView contentContainerStyle={st.pad} showsVerticalScrollIndicator={false}>
        <Text style={[st.title, { color: c.textPrimary }]}>{t('servers.sync.title', 'What {{name}} keeps', { name: inst.name })}</Text>
        <View style={[st.box, { borderColor: c.warning || c.border, backgroundColor: c.bgBase }]}>
          <Text style={[st.hint, { color: c.textSecondary }]}>{t('servers.sync.warning', 'This host stores what you sync, and whoever runs it can read it. Sync only what you are fine keeping there. Your other devices linked to it receive it.')}</Text>
        </View>
        <View style={st.devRow}>
          <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: c.textPrimary }}>{t('servers.sync.on', 'Sync with this host')}</Text>
          <Toggle value={on} onValueChange={setOn} accessibilityLabel={t('servers.sync.on', 'Sync with this host')} />
        </View>
        {on && (<>
          <View style={st.devRow}>
            <Feather name="check-square" size={16} color={c.textSecondary} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, color: c.textPrimary }}>{t('servers.sync.onlyChosen', 'Only entries I choose')}</Text>
              {!!onlyIds && <Text style={{ fontSize: 12, color: c.textGhost }}>{t('servers.sync.chosenN', '{{n}} chosen', { n: onlyIds.length })}</Text>}
            </View>
            <Toggle value={!!onlyIds} onValueChange={(v) => setOnlyIds(v ? (Array.isArray(sc.ids) ? sc.ids : []) : null)} accessibilityLabel={t('servers.sync.onlyChosen', 'Only entries I choose')} />
          </View>
          {!!onlyIds && (
            <Pressable onPress={pickInNotebook} style={[st.btnLine, { borderColor: c.accent, flex: 0 }]} accessibilityRole="button">
              <Text style={{ color: c.accent, fontWeight: '700' }}>{t('servers.sync.chooseInNotebook', 'Choose in the Library (search and filters)')}</Text>
            </Pressable>
          )}
          {!onlyIds && (<>
          <Text style={[st.sub, { color: c.textSecondary }]}>{t('servers.sync.kinds', 'Kinds')}</Text>
          {SYNC_KINDS.map(k => (
            <View key={k} style={st.devRow}>
              <Feather name={kl[k][1]} size={16} color={c.textSecondary} />
              <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }}>{kl[k][0]}</Text>
              <Toggle value={kinds.has(k)} onValueChange={() => toggle(kinds, setKinds, k)} accessibilityLabel={kl[k][0]} />
            </View>
          ))}
          <Text style={[st.sub, { color: c.textSecondary }]}>{t('servers.sync.folders', 'Folders')}</Text>
          <View style={st.devRow}>
            <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }}>{t('servers.sync.allFoldersRow', 'All folders (and entries outside folders)')}</Text>
            <Toggle value={allFolders} onValueChange={setAllFolders} accessibilityLabel={t('servers.sync.allFoldersRow', 'All folders (and entries outside folders)')} />
          </View>
          {!allFolders && [{ id: 'none', name: t('servers.sync.noFolder', 'Not in a folder') }, ...folders].map(f => (
            <View key={f.id} style={[st.devRow, { paddingLeft: 12 }]}>
              <Feather name={f.id === 'none' ? 'inbox' : 'folder'} size={15} color={c.textSecondary} />
              <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }} numberOfLines={1}>{f.name}</Text>
              <Toggle value={chosen.has(f.id)} onValueChange={() => toggle(chosen, setChosen, f.id)} accessibilityLabel={f.name} />
            </View>
          ))}
          </>)}
        </>)}
        <Pressable onPress={save} style={[st.btn, { backgroundColor: c.accent }]} accessibilityRole="button">
          <Text style={{ color: c.bgBase, fontWeight: '800' }}>{on ? t('servers.sync.save', 'Save and sync') : t('servers.sync.saveOff', 'Turn sync off')}</Text>
        </Pressable>
        <Text style={[st.hint, { color: c.textGhost }]}>{t('servers.sync.note', 'Turning a kind off later stops sending it; what was sent stays on the host until you delete it there.')}</Text>
      </ScrollView>
    </BottomSheet>
  );
}

/**
 * Signed out of a host (round 77): sign in again with the password, right here — the host's rooms,
 * Library and settings on this device stay. (Before, the only way back was Unlink and link again.)
 */
function SignInAgain({ inst, c, t, onError }) {
  const { status } = useServerStatus(inst.id);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  if (status !== 'signedOut') return null;
  const go = async () => {
    if (!pw || busy) return;
    setBusy(true); onError(null);
    try {
      await signInAgain(inst.id, pw, { deviceName: thisDeviceName(), platform: Platform.OS });
      setPw('');
      notify(t('servers.signedInAgain', 'Signed in again'));
    } catch (e) { onError(serverText(e)); } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      <Text style={[st.hint, { color: c.textSecondary }]}>{t('servers.signInAgainHint', 'This device was signed out of {{name}}. Sign in again as @{{handle}} — everything here stays.', { name: inst.name, handle: inst.handle })}</Text>
      <TextInput value={pw} onChangeText={setPw} onSubmitEditing={go} placeholder={t('servers.password', 'Password')} placeholderTextColor={c.textGhost} secureTextEntry autoCapitalize="none"
        style={{ borderWidth: 1, borderColor: c.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: c.textPrimary, backgroundColor: c.bgSurface, fontSize: 14 }} />
      <Pressable onPress={go} disabled={!pw || busy} style={[st.btn, { backgroundColor: c.accent, opacity: !pw || busy ? 0.5 : 1 }]} accessibilityRole="button">
        {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('servers.signInAgain', 'Sign in again')}</Text>}
      </Pressable>
    </View>
  );
}

/** A connection (a HOST): its status, what syncs, email, reconnect / unlink. */
function ServerSheet({ inst, onClose, c, t }) {
  const navigation = useNavigation();
  const [error, setError] = useState(null);
  const [scopeOpen, setScopeOpen] = useState(false);
  const doUnlink = () => ConfirmDialogService.show({
    title: t('servers.unlinkTitle', 'Unlink {{name}}?', { name: inst.name }),
    message: t('servers.unlinkBody2', 'This phone signs out of it. What came from it (rooms, Library entries, people) leaves this phone; nothing on the host is deleted. Link again to bring it back.'),
    confirmLabel: t('servers.unlink', 'Unlink'), destructive: true,
    onConfirm: async () => { await unlink(inst.id); onClose(); },
  });
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.8} expandable={false} eager>
      <View style={st.pad}>
        <Text style={[st.title, { color: c.textPrimary }]}>{inst.name}</Text>
        <Text style={[st.hint, { color: c.textSecondary }]}>{`${inst.url} · @${inst.handle}${inst.isOwner ? ` · ${t('servers.owner', 'owner')}` : ''}${inst.version ? ` · v${inst.version}` : ''}`}</Text>
        <StatusDot id={inst.id} c={c} t={t} />
        <Pressable onPress={() => setScopeOpen(true)} style={st.devRow} accessibilityRole="button">
          <Feather name="book" size={16} color={c.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, color: c.textPrimary }}>{t('servers.notebook', 'Sync my Library')}</Text>
            <Text style={[st.hint, { color: c.textSecondary }]}>{inst.notebookSync ? scopeSummary(inst.syncScope, t) : t('servers.notebookOff', 'Off — choose what to keep on this host')}</Text>
          </View>
          <Feather name="chevron-right" size={16} color={c.textGhost} />
        </Pressable>
        {scopeOpen && <SyncScopeSheet inst={inst} onClose={() => setScopeOpen(false)} c={c} t={t} onError={setError} />}
        <Pressable onPress={() => { onClose(); navigation.navigate('HostKeys', { instanceId: inst.id }); }} style={st.devRow} accessibilityRole="button">
          <Feather name="key" size={16} color={c.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, color: c.textPrimary }}>{t('hostKeys.title', 'Keys on the host')}</Text>
            <Text style={[st.hint, { color: c.textSecondary }]}>{t('hostKeys.rowHint', 'Provider keys for assistants that answer on this host — sealed, used by name')}</Text>
          </View>
          <Feather name="chevron-right" size={16} color={c.textGhost} />
        </Pressable>
        {/* Round 96: no email and password here (Account settings has them), and no Recently deleted
            (deleting is forever) — this host's sessions instead. */}
        <Pressable onPress={() => { onClose(); navigation.navigate('SettingsDevices', { instanceId: inst.id }); }} style={st.devRow} accessibilityRole="button">
          <Feather name="smartphone" size={16} color={c.textSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, color: c.textPrimary }}>{t('servers.sessions', 'Current sessions')}</Text>
            <Text style={[st.hint, { color: c.textSecondary }]}>{t('servers.sessionsHint', 'The devices signed in to {{name}} — sign one out', { name: inst.mode === 'hosted' ? t('cloud.name', 'Vexyline Cloud') : inst.name })}</Text>
          </View>
          <Feather name="chevron-right" size={16} color={c.textGhost} />
        </Pressable>
        <SignInAgain inst={inst} c={c} t={t} onError={setError} />
        {!!error && <Text style={{ color: c.danger, fontSize: 12.5 }}>{error}</Text>}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <Pressable onPress={() => connect(inst.id)} style={[st.btnLine, { borderColor: c.border }]} accessibilityRole="button">
            <Text style={{ color: c.textPrimary, fontWeight: '700' }}>{t('servers.reconnect', 'Reconnect')}</Text>
          </Pressable>
          <Pressable onPress={doUnlink} style={[st.btnLine, { borderColor: c.danger }]} accessibilityRole="button">
            <Text style={{ color: c.danger, fontWeight: '700' }}>{t('servers.unlink', 'Unlink')}</Text>
          </Pressable>
        </View>
      </View>
    </BottomSheet>
  );
}

/**
 * Settings → DEVICES: this phone and every device signed in with you, per
 * server; linking this phone (pairing link) and adding another device.
 */
export function DevicesScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const all = useSelector(st => st.instances?.list || EMPTY);
  // Round 96: opened from a host's sheet ("Current sessions") — only that host.
  const only = useRoute().params?.instanceId || null;
  const one = only ? all.find(x => x.id === only) || null : null;
  const list = one ? [one] : all;
  const [adding, setAdding] = useState(false);
  if (one) {
    return (
      <SettingsPage title={t('servers.sessions', 'Current sessions')} subtitle={one.mode === 'hosted' ? t('cloud.name', 'Vexyline Cloud') : `${one.name} · ${one.url.replace(/^https?:\/\//, '')}`} icon="smartphone">
        <SectionHeader title={one.mode === 'hosted' ? t('cloud.name', 'Vexyline Cloud') : one.name} hint={`@${one.handle}`} />
        <Card><View style={{ padding: 14 }}><DevicesBlock inst={one} c={c} t={t} /></View></Card>
        <Footnote>{t('devices.note1', 'A device signed out loses access at once.')}</Footnote>
      </SettingsPage>
    );
  }
  return (
    <SettingsPage title={t('settings.nav.devices', 'Devices')} subtitle={t('devices.subtitle', 'This phone and your other devices — on your own host or the hosted one')} icon="smartphone">
      <SectionHeader title={t('devices.thisPhone', 'This phone')} />
      <Card>
        <Row icon="smartphone" label={DEVICE_NAME} value={list.length ? t('devices.linkedToHosts', 'Linked to {{n}} host(s)', { n: list.length }) : t('devices.notLinked', 'Works on its own — link it to sync with your other devices')} />
        <Row icon="link" label={t('devices.linkPhone', 'Link this phone (pairing link)')} onPress={() => setAdding(true)} />
      </Card>
      {/* Vexyline Cloud first (round 82, asked for), then your own hosts. */}
      {[...list].sort((x, y) => (y.mode === 'hosted') - (x.mode === 'hosted')).map(inst => (
        <React.Fragment key={inst.id}>
          <SectionHeader title={inst.name} hint={`@${inst.handle} · ${inst.url.replace(/^https?:\/\//, '')}`} />
          <Card><View style={{ padding: 14 }}><DevicesBlock inst={inst} c={c} t={t} /></View></Card>
        </React.Fragment>
      ))}
      <Footnote>{t('devices.note', 'A device signed out loses access at once. Your own host keeps everything on your machine; the hosted one, in Vexyline\'s cloud.')}</Footnote>
      {adding && <AddSheet onClose={() => setAdding(false)} c={c} t={t} linked={list} />}
    </SettingsPage>
  );
}

export default function ServersScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const list = useSelector(st => st.instances?.list || EMPTY);
  const params = useRoute().params || {};
  const [adding, setAdding] = useState(params.link ? 'link' : params.open === 'add' ? 'join' : false);   // false | 'link' | 'join'
  // Opened from a vexyline:// link (round 37 N4): its sheet, filled in.
  useEffect(() => { if (params.link) setAdding('link'); }, [params.link, params.at]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState(null);
  const navigation = useNavigation();
  // Opened again from the Rooms screen with new params. A server's people
  // have their own screen now (round 35 S3).
  useEffect(() => { if (params.open === 'add') setAdding('join'); if (params.space) navigation.replace('ServerPeople', { serverId: params.space }); }, [params.open, params.space]);   // eslint-disable-line react-hooks/exhaustive-deps
  const inst = list.find(x => x.id === open) || null;
  // The hosted service is one connection among others (mode 'hosted');
  // self-hosted and custom ones sit beside it — any mix works at once.
  const cloud = list.find(x => x.mode === 'hosted') || null;
  const own = list.filter(x => x !== cloud);
  return (
    <SettingsPage title={t('settings.nav.connections', 'Connections')} subtitle={t('servers.subtitleHosts', 'The Vexyline HOSTS this phone uses — the cloud, your own, or several at once. Servers with rooms live on them (Rooms → Add).')} icon="globe">
      <SectionHeader title={t('servers.cloud', 'Vexyline cloud')} />
      <Card>
        {cloud
          ? <Row icon="cloud" label={cloud.name} value={`@${cloud.handle}`} right={<StatusDot id={cloud.id} c={c} t={t} compact />} onPress={() => setOpen(cloud.id)} />
          : <Row icon="cloud" label={t('servers.cloudName', 'Hosted by Vexyline')} value={t('servers.cloudSoonHost', 'Not available yet — use your own host meanwhile')} />}
      </Card>
      <SectionHeader title={t('servers.hostsTitle', 'Your own and custom hosts')} />
      <Card>
        {own.map(x => (
          <Row key={x.id} icon="globe" label={x.name} value={`@${x.handle} · ${x.url.replace(/^https?:\/\//, '')}`} right={<StatusDot id={x.id} c={c} t={t} compact />} onPress={() => setOpen(x.id)} />
        ))}
        <Row icon="plus" label={t('servers.addHost', 'Link a host (link or QR code)')} onPress={() => setAdding('link')} />
      </Card>
      <Footnote>
        {t('servers.noteHost', 'If your organization runs its own Vexyline server, scan the QR code it shows or sign in with its address. The app keeps working offline; hosts catch up when they are reachable. Servers (with rooms, people and invites) are made and joined from Rooms → Add.')}
      </Footnote>
      {adding && <AddSheet key={params.at || 'add'} onClose={() => setAdding(false)} c={c} t={t} linked={list} autoPaste={adding === 'join' && !params.link} initialText={params.link || ''} />}
      {!!inst && <ServerSheet inst={inst} onClose={() => setOpen(null)} c={c} t={t} />}
    </SettingsPage>
  );
}

const EMPTY = [];

const st = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingBottom: 24, gap: 10 },
  title: { fontSize: 17, fontWeight: '700' },
  sub: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 8 },
  hint: { fontSize: 12.5, lineHeight: 17 },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  icon: { width: 46, height: 46, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btn: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  small: { paddingHorizontal: 14, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btnLine: { flex: 1, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  devRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  box: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, gap: 6 },
});
