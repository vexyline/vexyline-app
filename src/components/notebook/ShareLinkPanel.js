/**
 * "Share a link" (round 43 P3; round 87: ANY entry) — in the Share part of the
 * entry's ⋯ sheet: anyone WITH THE LINK opens the entry's own page in the web
 * app — no account needed — served read-only by the host that keeps it. A
 * personal workspace sends its files along; a 3D scene that places other
 * entries is put together first; an app shows as it is.
 * Copy the link; turn it off any time (the page then says it is gone).
 *
 * Round 52: pick WHICH host publishes it (your own entries: any host that keeps
 * your Library; a server's: its host, chosen for you). Round 90: no length to
 * pick — the link is the entry's own address, on until you turn it off; an app is
 * shared as it is (its published copy once published).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, ScrollView, Image } from 'react-native';
import { useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { shareExtra } from '../../services/share/shareExtra';
import { cardPreview } from '../../services/share/shareCard';
import { shareLink, revokeLink, linksOf, linkHostsOf } from '../../services/server/directory';
import { pushEntryNow } from '../../services/server/notebookSync';
import { statusOf } from '../../services/server/instances';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import { formatDayMonth } from '../../utils/format';

const EMPTY = [];

/** People you can choose for a link on this host: contacts with an account there. Pure — tested. */
export function peopleOn(contacts, host) {
  const seen = new Set();
  return (contacts || []).filter(x => x.type === 'person' && x.accountId && x.instanceId === host && !seen.has(x.accountId) && seen.add(x.accountId))
    .map(x => ({ accountId: x.accountId, name: x.name || (x.handle ? `@${x.handle}` : '…') }));
}
/** Is the link's audience what is picked now? Pure — tested. */
export function sameAudience(linkPeople, only) {
  const a = Array.isArray(linkPeople) ? [...linkPeople].sort() : [];
  const b = only ? [...only].sort() : [];
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export default function ShareLinkPanel({ artifact, instanceId }) {
  const c = useTheme().colors;
  const t = useT();
  const instances = useSelector(s => s.instances?.list || EMPTY);
  const servers = useSelector(s => s.contacts?.servers || EMPTY);
  const hosts = useMemo(
    () => linkHostsOf(artifact, { instances: { list: instances }, contacts: { servers } }),
    [artifact, instances, servers],
  );
  const [host, setHost] = useState(instanceId && hosts.includes(instanceId) ? instanceId : (hosts[0] || instanceId));
  const [link, setLink] = useState(undefined);   // undefined: loading · null: none
  const [busy, setBusy] = useState(false);
  // Round 90: who opens it — anyone with the link, or only people you choose (signed in on this host).
  const contacts = useSelector(s => s.contacts?.contacts || EMPTY);
  const people = useMemo(() => peopleOn(contacts, host), [contacts, host]);
  const [only, setOnly] = useState(null);         // null: anyone · Set of account ids
  useEffect(() => { if (link !== undefined) setOnly(Array.isArray(link?.people) && link.people.length ? new Set(link.people) : null); }, [link]);

  useEffect(() => {
    let live = true;
    setLink(undefined);
    linksOf(host, artifact).then(l => live && setLink(l[0] || null)).catch(() => live && setLink(null));
    return () => { live = false; };
  }, [host, artifact.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (e) => notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message });
  const on = async () => {
    setBusy(true);
    try {
      if (statusOf(host)?.status !== 'online') throw new Error(t('share.link.hostAway', '{{host}} is not connected right now — pick another host or try again when it is.', { host: hostName(host) }));
      // A host that doesn't keep your Library gets this entry first (round 54), then makes the link.
      const keeps = instances.find(i => i.id === host)?.notebookSync;
      if (!artifact.serverId && !keeps) await pushEntryNow(host, artifact);
      setLink(await shareLink(host, artifact, 0, await shareExtra(host, artifact), only ? [...only] : []));
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  // Only an open link shows its picture to anyone (one for chosen people shows nothing of it).
  const preview = link && !link.people?.length ? cardPreview(artifact.id) : null;
  const off = async () => { setBusy(true); try { await revokeLink(host, link.token); setLink(null); notify({ kind: 'ok', icon: 'link-2', text: t('share.link.off', 'The link is turned off') }); } catch (e) { fail(e); } finally { setBusy(false); } };
  const copy = () => { Clipboard.setStringAsync(link.url).catch(() => {}); notify({ kind: 'ok', icon: 'copy', text: t('servers.copied', 'Link copied') }); };

  const hostName = (id) => {
    const h = instances.find(i => i.id === id);
    return h ? (h.mode === 'hosted' ? t('servers.cloud', 'Vexyline cloud') : (h.name || t('info.sync.aHost', 'a host'))) : t('info.sync.aHost', 'a host');
  };
  const ends = link && (link.expiresAt
    ? t('share.link.ends', 'Ends {{date}}', { date: formatDayMonth(new Date(link.expiresAt)) })
    : t('share.link.noEnd', 'On until you turn it off'));

  return (
    <View style={[st.wrap, { backgroundColor: c.bgBase }]}>
      <View style={st.line}>
        <Feather name="globe" size={18} color={c.textSecondary} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }}>{t('share.link.who', 'Anyone with the link')}</Text>
          <Text style={{ fontSize: 12.5, color: c.textGhost }}>{t('share.link.whoHint2', 'Opens it in Vexyline on the web — no account needed. Only you can change it.')}</Text>
        </View>
      </View>
      {artifact.e2e === true && !link && (
        // Round 120: an entry from an encrypted room — a link is the one way a readable copy leaves this device.
        <View style={st.line}>
          <Feather name="lock" size={16} color={c.warning || c.textSecondary} />
          <Text style={{ flex: 1, fontSize: 12.5, color: c.textSecondary }}>{t('share.link.fromE2e', 'This entry is from an encrypted room. A link puts a readable copy on the host you pick.')}</Text>
        </View>
      )}

      {/* Which host publishes it — chosen for you on a server (its host). */}
      {artifact.serverId ? (
        <Text style={[st.label, { color: c.textGhost }]}>{t('share.link.serverHost', 'Published by this server\'s host — {{host}}', { host: hostName(host) })}</Text>
      ) : hosts.length > 1 ? (<>
        <Text style={[st.label, { color: c.textGhost }]}>{t('share.link.host', 'Published by')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
          {hosts.map(id => (
            <Pressable key={id} onPress={() => setHost(id)} disabled={busy}
              style={[st.chip, { borderColor: id === host ? c.accent : c.border, backgroundColor: id === host ? c.accentSoft || c.bgElevated : 'transparent' }]}
              accessibilityRole="button" accessibilityState={{ selected: id === host }}>
              <Feather name="server" size={13} color={id === host ? c.accent : c.textSecondary} />
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusOf(id)?.status === 'online' ? (c.success || '#3BB273') : c.textGhost }} />
              <Text style={{ fontSize: 13, fontWeight: '600', color: id === host ? c.accent : c.textPrimary }} numberOfLines={1}>{hostName(id)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </>) : null}

      {link !== undefined && (
        <View style={{ gap: 8 }}>
          <Text style={[st.label, { color: c.textGhost }]}>{t('share.link.audience', 'Who opens it')}</Text>
          <View style={st.wrapChips}>
            {[{ id: 'any', icon: 'globe', label: t('share.link.anyone', 'Anyone with the link') }, { id: 'only', icon: 'users', label: t('share.link.chosen', 'People you choose') }].map(o => {
              const on = (o.id === 'only') === !!only;
              return (
                <Pressable key={o.id} disabled={busy} onPress={() => setOnly(o.id === 'only' ? (only || new Set()) : null)}
                  style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentSoft || c.bgElevated : 'transparent' }]}
                  accessibilityRole="button" accessibilityState={{ selected: on }}>
                  <Feather name={o.icon} size={13} color={on ? c.accent : c.textSecondary} />
                  <Text style={{ fontSize: 13, fontWeight: '600', color: on ? c.accent : c.textPrimary }}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {!!only && (people.length ? people.map(p => {
            const on = only.has(p.accountId);
            return (
              <Pressable key={p.accountId} disabled={busy} onPress={() => setOnly(prev => { const n = new Set(prev || []); if (n.has(p.accountId)) n.delete(p.accountId); else n.add(p.accountId); return n; })}
                style={st.line} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Feather name={on ? 'check-square' : 'square'} size={18} color={on ? c.accent : c.textSecondary} />
                <Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }} numberOfLines={1}>{p.name}</Text>
              </Pressable>
            );
          }) : <Text style={{ fontSize: 12.5, color: c.textGhost }}>{t('share.link.noPeople', 'No contacts on this host yet — people you talk with there appear here.')}</Text>)}
          {!!only && <Text style={{ fontSize: 12, color: c.textGhost }}>{t('share.link.chosenHint', 'They open it signed in to this host; nobody else can, even with the link.')}</Text>}
          {!!link && !sameAudience(link.people, only) && (
            <Pressable onPress={on} disabled={busy || (!!only && !only.size)} style={[st.btn, { borderWidth: 1, borderColor: c.accent }]} accessibilityRole="button">
              <Text style={{ color: c.accent, fontWeight: '800' }}>{t('share.link.saveAudience', 'Save who opens it')}</Text>
            </Pressable>
          )}
        </View>
      )}

      {link === undefined ? <ActivityIndicator color={c.accent} /> : link ? (<>
        <Pressable onPress={copy} style={[st.url, { borderColor: c.border, backgroundColor: c.bgElevated }]} accessibilityRole="button" accessibilityLabel={t('share.link.copy', 'Copy the link')}>
          <Text style={{ flex: 1, fontSize: 13, color: c.textPrimary }} numberOfLines={1}>{link.url}</Text>
          <Feather name="copy" size={16} color={c.accent} />
        </Pressable>
        <Text style={[st.label, { color: c.textGhost }]}>{ends}</Text>
        {/* Round 147: the picture the link carries, as X, Telegram, Slack… will show it (an open link). */}
        {!!preview && (
          <View style={{ gap: 6 }}>
            <Text style={[st.label, { color: c.textGhost }]}>{t('share.link.preview', 'Pasted on X, Telegram or Slack, the link shows this')}</Text>
            <Image source={{ uri: preview }} resizeMode="cover" accessibilityLabel={t('share.link.previewLabel', 'The link\'s picture')}
              style={{ width: '100%', aspectRatio: 1200 / 630, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, backgroundColor: c.bgElevated }} />
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={copy} style={[st.btn, { backgroundColor: c.accent, flex: 1 }]} accessibilityRole="button">
            <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('share.link.copy', 'Copy the link')}</Text>
          </Pressable>
          <Pressable onPress={off} disabled={busy} style={[st.btn, { borderWidth: 1, borderColor: c.border, paddingHorizontal: 16 }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color={c.danger} /> : <Text style={{ color: c.danger, fontWeight: '700' }}>{t('share.link.turnOff', 'Turn off')}</Text>}
          </Pressable>
        </View>
      </>) : (<>
        <Pressable onPress={on} disabled={busy || (!!only && !only.size)} style={[st.btn, { backgroundColor: c.accent, opacity: only && !only.size ? 0.5 : 1 }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('share.link.make', 'Make a link')}</Text>}
        </Pressable>
      </>)}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { borderRadius: 14, padding: 14, gap: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { fontSize: 12.5, fontWeight: '600' },
  chips: { gap: 8 },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, maxWidth: 220 },
  url: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12 },
  btn: { height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
