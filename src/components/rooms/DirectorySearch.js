/**
 * Rooms search → SERVERS and APPS (round 43 U5/P2): the open servers and the
 * published apps on your hosts — none above the maturity you allow. A server:
 * Join (or open it when you are in). An app: its card, and "Add to my
 * Library" with a folder chosen IN the same sheet.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator, ScrollView, Keyboard } from 'react-native';
import Skeleton from '../ui/Skeleton';
import { useSelector } from 'react-redux';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { findServers, findApps, findPublicApps, previewPublishedApp } from '../../services/server/directory';
import { useNavigation } from '@react-navigation/native';
import { openOver } from '../../features/jobs/openJob';
import { joinByHandle, requestJoin } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import { levelLabel } from '../../features/servers/maturity';
import EntryIcon from '../notebook/EntryIcon';
import ServerAvatar from '../servers/ServerAvatar';
import { useBlobUri } from '../../services/server/useBlobUri';

/** A server's picture in search (round 46 S1): yours from the phone, others' from their host. */
function FoundServerAvatar({ sv }) {
  const mine = useSelector(st => (st.contacts?.servers || []).find(x => x.id === sv.id)) || null;
  const remote = useBlobUri(!mine?.avatarUri && sv.avatar ? sv.instanceId : null, sv.avatar || null);
  return <ServerAvatar server={{ name: sv.name, avatarUri: mine?.avatarUri || remote || null, avatarColor: mine?.avatarColor || sv.color || null }} size={40} />;
}

const EMPTY = [];

function useFound(kind, q) {
  const hosts = useSelector(st => st.instances?.list || EMPTY);
  const maturity = useSelector(st => st.privacy?.maturity || 0);
  const [found, setFound] = useState(null);
  useEffect(() => {
    // Round 115: apps without a host of your own — Vexyline Cloud's public directory.
    if (!hosts.length && kind === 'apps') {
      let live = true;
      setFound(null);
      const id = setTimeout(() => { findPublicApps(q).catch(() => []).then(r => { if (live) setFound(r); }); }, q ? 250 : 0);
      return () => { live = false; clearTimeout(id); };
    }
    if (!hosts.length) { setFound([]); return undefined; }
    let live = true;
    setFound(null);
    const id = setTimeout(() => {
      const fn = kind === 'apps' ? findApps : findServers;
      Promise.all(hosts.map(h => fn(h.id, q.replace(/^#/, ''), maturity).then(r => r.map(x => ({ ...x, instanceId: h.id, hostName: h.name }))).catch(() => [])))
        .then(all => { if (live) setFound(all.flat()); });
    }, q ? 250 : 0);
    return () => { live = false; clearTimeout(id); };
  }, [kind, q, hosts, maturity]);
  return { found, hosts };
}

export function ServerSearch({ query, bottomInset = 0, onOpenServer = null }) {
  const c = useTheme().colors;
  const t = useT();
  const q = String(query || '').trim();
  const { found, hosts } = useFound('servers', q);
  const [busy, setBusy] = useState(null);
  const [asked, setAsked] = useState(() => new Set());
  const join = async (sv) => {
    setBusy(sv.id);
    // A private server: ask to join it (round 48); its managers answer.
    if (sv.private) {
      try { await requestJoin(sv.instanceId, sv.handle); setAsked(a => new Set([...a, sv.id])); notify({ kind: 'ok', icon: 'send', text: t('servers.requestSent', 'Asked to join {{name}}', { name: sv.name }) }); }
      catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message }); } finally { setBusy(null); }
      return;
    }
    try { const s = await joinByHandle(sv.instanceId, sv.handle); notify({ kind: 'ok', icon: 'check', text: t('servers.joinedFound', 'You joined {{name}}', { name: sv.name }) }); if (s) onOpenServer?.(s); }
    catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message }); } finally { setBusy(null); }
  };
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + 80 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      {!hosts.length && <Text style={[st.hint, { color: c.textGhost }]}>{t('rooms.searchNeedsHost', 'Link a host to find servers and apps.')}</Text>}
      {found === null && <Skeleton.Found rows={4} radius={20} trailing />}
      {(found || []).map(sv => (
        <Pressable key={`${sv.instanceId}:${sv.id}`} disabled={!sv.isMember && (sv.requested || asked.has(sv.id))} onPress={() => { Keyboard.dismiss(); if (sv.isMember) onOpenServer?.({ id: sv.id }); else join(sv); }} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
          <FoundServerAvatar sv={sv} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{sv.name}</Text>
            <Text style={{ fontSize: 12.5, color: c.accent }} numberOfLines={1}>#{sv.handle}<Text style={{ color: c.textGhost }}>{`  ·  ${sv.private ? t('servers.private', 'Private') : t('servers.memberCount', '{{n}} members', { n: sv.members })}${sv.maturity ? `  ·  ${levelLabel(sv.maturity)}` : ''}`}</Text></Text>
            {!!sv.description && <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>{sv.description}</Text>}
          </View>
          {busy === sv.id ? <ActivityIndicator color={c.accent} /> : sv.isMember
            ? <Feather name="chevron-right" size={17} color={c.textGhost} />
            : (sv.requested || asked.has(sv.id))
              ? <Text style={{ fontSize: 12.5, color: c.textGhost }}>{t('servers.requested', 'Asked')}</Text>
              : <View style={[st.add, { backgroundColor: c.accent }]}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{sv.private ? t('servers.ask', 'Ask to join') : t('servers.joinButton', 'Join')}</Text></View>}
        </Pressable>
      ))}
      {found !== null && !!hosts.length && !found.length && <Text style={[st.hint, { color: c.textGhost }]}>{q ? t('rooms.searchNoServers', 'No open server matches.') : t('rooms.searchServersHint', 'Open servers on your hosts — type a #handle or a name.')}</Text>}
    </ScrollView>
  );
}

export function AppSearch({ query, bottomInset = 0 }) {
  const c = useTheme().colors;
  const t = useT();
  const navigation = useNavigation();
  const q = String(query || '').trim();
  const { found, hosts } = useFound('apps', q);
  const [opening, setOpening] = useState(null);
  // Its own app screen (round 44 R7): a preview, with "Add to my Library" there.
  const setOpen = async (a) => {
    setOpening(a.id);
    try { const id = await previewPublishedApp(a.instanceId, a.id, a.entry || null); openOver(navigation, 'Artifact', { artifactId: id }); }
    catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message }); }
    finally { setOpening(null); }
  };
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + 80 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      {found === null && <Skeleton.Found rows={4} radius={12} />}
      {(found || []).map(a => (
        <Pressable key={`${a.instanceId}:${a.id}`} onPress={() => setOpen(a)} style={({ pressed }) => [st.row, pressed && { backgroundColor: c.bgElevated }]} accessibilityRole="button">
          <View style={[st.icon, { backgroundColor: c.bgElevated }]}><EntryIcon icon="box" color={c.accent} size={20} appIcon={a.appIcon || null} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{a.title}</Text>
            <Text style={{ fontSize: 12.5, color: c.textGhost }} numberOfLines={1}>{[a.by, a.hostName].filter(Boolean).join(' · ')}</Text>
            {!!a.description && <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>{a.description}</Text>}
          </View>
          {opening === a.id ? <ActivityIndicator color={c.accent} /> : <Feather name="chevron-right" size={17} color={c.textGhost} />}
        </Pressable>
      ))}
      {found !== null && !found.length && <Text style={[st.hint, { color: c.textGhost }]}>{q ? t('rooms.searchNoApps', 'No published app matches.') : hosts.length ? t('rooms.searchAppsHint', 'Apps published on your hosts — type a name.') : t('rooms.searchAppsPublic', 'Apps published on Vexyline Cloud — type a name.')}</Text>}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 9 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 13, padding: 16, textAlign: 'center' },
  add: { paddingHorizontal: 14, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
