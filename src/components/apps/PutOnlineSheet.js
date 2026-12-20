/**
 * PUT ONLINE (round 81, asked for): an app, or a website project, on the web at its own address,
 * from its own sheet — no server, no containers. Where (a linked host, Vexyline Cloud first), the
 * address name, Put online / Update / Take offline, open and copy the link. The same sheet leads on
 * to what runs more than files: Cloud machines, and projects with containers (a server's).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import BottomSheet from '../ui/BottomSheet';
import { SheetHead, InfoCard, sheetStyles } from '../sheets/EntitySheetKit';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { store } from '../../store';
import { patchArtifact } from '../../store/slices/notebookSlice';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import { handleProblem, projectHome } from '../../services/server/projects';
import * as S from '../../services/server/sites';

import { openWeb } from '../../utils/safeLink';
export default function PutOnlineSheet({ visible, onClose, artifact, onMachines, onProjects }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const hosts = useMemo(() => (visible && artifact ? S.siteHosts(store.getState(), artifact) : []), [visible, artifact]);
  const [hostId, setHostId] = useState(null);
  const host = hosts.find(h => h.id === hostId) || hosts[0] || null;
  const [info, setInfo] = useState(null);      // the host's site.list answer
  const [loadErr, setLoadErr] = useState(null);
  const [slug, setSlug] = useState('');
  const [busy, setBusy] = useState(null);       // what is being done, in words
  const site = S.siteOf(info, artifact);
  // Round 91: HOW this goes online, from its files — only that is offered.
  const way = useMemo(() => (visible && artifact ? S.wayHere(artifact) : null), [visible, artifact]);
  const filesWay = S.FILE_WAYS.has(way);

  // Round 90: the entry knows it is online (and where) — its ⋯ says "Online — where it runs".
  const remember = useCallback((instanceId, s) => {
    if (!artifact?.id) return;
    const want = s ? { instanceId, url: s.url, kind: 'site' } : null;
    const have = artifact.online || null;
    if (have?.url === want?.url && have?.instanceId === want?.instanceId) return;
    if (!want && have && have.instanceId !== instanceId) return;   // online elsewhere
    store.dispatch(patchArtifact({ id: artifact.id, online: want }));
  }, [artifact]);
  const load = useCallback(async () => {
    if (!host) return;
    setLoadErr(null);
    try {
      const res = await S.list(host.id);
      setInfo(res);
      remember(host.id, S.siteOf(res, artifact));
    } catch (e) { setInfo(null); setLoadErr(serverText(e) || e?.message || String(e)); }
  }, [host]);
  useEffect(() => { if (visible && filesWay) { setInfo(null); load(); } }, [visible, load, filesWay]);
  useEffect(() => { setSlug(site?.slug || ''); }, [site?.slug, visible]);

  if (!visible || !artifact) return null;
  const domain = info?.appsDomain;
  const slugBad = slug.trim() ? handleProblem(slug) : null;
  const changedSlug = !!slug.trim() && slug.trim().toLowerCase() !== (site?.slug || '');
  // Round 94: from a server's Library or from your own (synced with a host) alike.
  const home = projectHome(store.getState(), artifact);
  const canDocker = (artifact.type === 'workspace' || (artifact.type === 'app' && !!artifact.workspaceId)) && !!home && way === 'containers';

  const put = async () => {
    if (!host || busy || slugBad) return;
    setBusy(t('site.step.preparing', 'Getting the files ready…'));
    try {
      const s = await S.putOnline(host.id, artifact, {
        slug: changedSlug ? slug.trim().toLowerCase() : null,
        onStep: ({ done, total }) => setBusy(t('site.step.sending', 'Sending files ({{done}} of {{total}})…', { done, total })),
      });
      setInfo((prev) => ({ ...(prev || {}), sites: [s, ...((prev?.sites) || []).filter(x => x.id !== s.id)] }));
      remember(host.id, s);
      notify({ kind: 'ok', icon: 'globe', text: site ? t('site.updated', 'Updated — {{url}}', { url: s.url }) : t('site.online', 'Online at {{url}}', { url: s.url }) });
    } catch (e) {
      notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message || String(e) });
    } finally { setBusy(null); }
  };

  const offline = async () => {
    if (!site || busy) return;
    setBusy(t('site.step.offline', 'Taking it offline…'));
    try {
      await S.takeOffline(host.id, site.id);
      setInfo((prev) => ({ ...(prev || {}), sites: (prev?.sites || []).filter(x => x.id !== site.id) }));
      remember(host.id, null);
      notify({ kind: 'ok', icon: 'globe', text: t('site.offlineDone', 'Taken offline') });
    } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || String(e) }); } finally { setBusy(null); }
  };

  const copy = async () => { await Clipboard.setStringAsync(site.url); notify({ kind: 'ok', icon: 'copy', text: t('site.copied', 'Link copied') }); };

  return (
    <BottomSheet visible onClose={busy ? () => {} : onClose} snapTo={0.7} eager
      header={<SheetHead c={c} t={t} title={t('site.goOnline', 'Go online')} />}>
      <View style={sheetStyles.pad}>
        {hosts.length === 0 ? (
          <InfoCard c={c}>
            <Text style={[st.body, { color: c.textSecondary }]}>
              {t('site.noHost', 'Sign in to Vexyline Cloud, or link a host of your own (Settings → Devices and Connections), to put it online.')}
            </Text>
          </InfoCard>
        ) : (
          <>
            {hosts.length > 1 && (
              <>
                <Text style={[st.label, { color: c.textGhost }]}>{t('site.where', 'Where')}</Text>
                <View style={st.chips}>
                  {hosts.map(h => {
                    const on = h.id === host?.id;
                    return (
                      <Pressable key={h.id} disabled={!!busy} onPress={() => setHostId(h.id)}
                        style={[st.chip, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent' }]}>
                        <Feather name={h.mode === 'hosted' ? 'cloud' : 'server'} size={14} color={on ? c.accent : c.textSecondary} />
                        <Text style={{ color: on ? c.accent : c.textPrimary, fontSize: 13.5, fontWeight: '600' }} numberOfLines={1}>
                          {h.mode === 'hosted' ? t('site.cloud', 'Vexyline Cloud') : (h.name || h.url)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            {!filesWay ? (
              <InfoCard c={c}>
                <Text style={[st.body, { color: c.textSecondary }]}>
                  {way === 'bevyUnbuilt' ? t('site.wayBuild', 'This game is not built yet. Build it first (⋯ → Build the game) — then it goes online as it is, its game and assets with it.')
                    : way === 'containers' ? (canDocker ? (host?.mode === 'hosted' ? t('site.wayMachine', 'This project runs as a server — in one of your Cloud machines, below.') : t('site.wayContainers', 'This project runs with containers (its docker compose file or Dockerfile) — below.'))
                      : t('site.wayContainersSync', 'This project runs with containers. Turn on Library sync with Vexyline Cloud (or your host) so its files are there, then come back here.'))
                      : t('site.wayNone', 'Nothing here can go online yet: a site needs an index.html, a game needs to be built, a server needs a docker compose file.')}
                </Text>
              </InfoCard>
            ) : !info && !loadErr ? (
              <View style={st.center}><ActivityIndicator color={c.accent} /></View>
            ) : loadErr ? (
              <InfoCard c={c}>
                <Text style={[st.body, { color: c.textSecondary }]}>{loadErr}</Text>
                <Pressable onPress={load} hitSlop={8}><Text style={{ color: c.accent, fontWeight: '600', marginTop: 8 }}>{t('common.retry', 'Try again')}</Text></Pressable>
              </InfoCard>
            ) : !info.enabled ? (
              <InfoCard c={c}>
                <Text style={[st.body, { color: c.textSecondary }]}>
                  {t('site.off', 'This host has no address for apps yet. Its owner sets VEXYLINE_APPS_DOMAIN (see the setup guide).')}
                </Text>
              </InfoCard>
            ) : (
              <>
                {site ? (
                  <View style={[st.live, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
                    <View style={[st.dot, { backgroundColor: c.success || '#30a46c' }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{site.url?.replace(/^https:\/\//, '')}</Text>
                      <Text style={{ color: c.textGhost, fontSize: 12.5 }}>{S.sizeWords(site, t)}</Text>
                    </View>
                    <Pressable onPress={() => openWeb(site.url)} hitSlop={8} accessibilityLabel={t('site.open', 'Open')} style={st.icon}>
                      <Feather name="external-link" size={18} color={c.accent} />
                    </Pressable>
                    <Pressable onPress={copy} hitSlop={8} accessibilityLabel={t('site.copy', 'Copy link')} style={st.icon}>
                      <Feather name="copy" size={18} color={c.accent} />
                    </Pressable>
                  </View>
                ) : (
                  <Text style={[st.body, { color: c.textSecondary }]}>
                    {way === 'bevy' ? t('site.aboutGame', 'Anyone with the link plays this game in a browser, without an account (WebGL2). It is a copy — update it after you build again.')
                      : artifact.type !== 'workspace'
                      ? t('site.aboutApp', 'Anyone with the link opens this app in a browser, without an account. What it saves stays in their browser; it is a copy — update it after you change the app.')
                      : t('site.aboutProject', 'The folder with its index.html goes online (the project, or its dist / build). Files only: for a server process or a database, run it as a project with containers.')}
                  </Text>
                )}

                <Text style={[st.label, { color: c.textGhost }]}>{t('site.address', 'Address')}</Text>
                <View style={[st.field, { borderColor: slugBad ? c.danger : c.border, backgroundColor: c.bgInput }]}>
                  <TextInput value={slug} onChangeText={setSlug} editable={!busy} autoCapitalize="none" autoCorrect={false}
                    placeholder={t('site.slugAuto', 'made from the name')} placeholderTextColor={c.textGhost}
                    style={[st.input, { color: c.textPrimary }]} />
                  <Text style={{ color: c.textGhost, fontSize: 14 }} numberOfLines={1}>.{domain}</Text>
                </View>
                {slugBad ? <Text style={{ color: c.danger, fontSize: 12.5, marginTop: 4 }}>
                  {slugBad === 'length' ? t('site.slugLength', '3 to 40 characters') : t('site.slugChars', 'Lower-case letters, digits and single dashes')}
                </Text> : null}

                <Pressable disabled={!!busy || !!slugBad} onPress={put}
                  style={[st.primary, { backgroundColor: c.accent, opacity: busy || slugBad ? 0.6 : 1 }]}>
                  {busy ? <ActivityIndicator color="#fff" size="small" /> : <Feather name={site ? 'refresh-cw' : 'globe'} size={17} color="#fff" />}
                  <Text style={st.primaryText} numberOfLines={1}>{busy || (site ? t('site.update', 'Update') : t('site.put', 'Put online'))}</Text>
                </Pressable>
                {site && !busy ? (
                  <Pressable onPress={offline} style={st.secondary} hitSlop={6}>
                    <Text style={{ color: c.danger, fontWeight: '600' }}>{t('site.takeOffline', 'Take offline')}</Text>
                  </Pressable>
                ) : null}
                {info.limits ? <Text style={[st.foot, { color: c.textGhost }]}>
                  {info.limits.sites === 1
                    ? t('site.limitOne', 'One site of up to {{mb}} MB on this plan — Plus and Pro have more.', { mb: Math.round(info.limits.bytes / 1048576) })
                    : t('site.limits', 'Up to {{count}} sites of {{mb}} MB each on this plan.', { count: info.limits.sites, mb: Math.round(info.limits.bytes / 1048576) })}
                </Text> : null}
              </>
            )}

            {/* More than files: machines and containers — where to go next, from the same sheet. */}
            <View style={[st.more, { borderTopColor: c.border }]}>
              {canDocker ? (
                <Pressable style={st.moreRow} onPress={onProjects} disabled={!!busy}>
                  <Feather name="box" size={17} color={c.textSecondary} />
                  <View style={{ flex: 1 }}>
                    {/* Round 116: on Vexyline Cloud a project runs in one of your machines. */}
                    <Text style={{ color: c.textPrimary, fontSize: 14.5 }}>{host?.mode === 'hosted' ? t('site.inMachine', 'Run it in a Cloud machine') : t('site.withContainers', 'Run it with containers')}</Text>
                    <Text style={{ color: c.textGhost, fontSize: 12.5 }}>{host?.mode === 'hosted' ? t('site.inMachineHint', 'Its server, with its variables, at its own address') : t('site.withContainersHint', 'Its docker compose file: a server, a database, variables')}</Text>
                  </View>
                  <Feather name="chevron-right" size={17} color={c.textGhost} />
                </Pressable>
              ) : null}
              {host?.mode === 'hosted' && onMachines ? (
                <Pressable style={st.moreRow} onPress={onMachines} disabled={!!busy}>
                  <Feather name="cpu" size={17} color={c.textSecondary} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.textPrimary, fontSize: 14.5 }}>{t('site.machines', 'Cloud machines')}</Text>
                    <Text style={{ color: c.textGhost, fontSize: 12.5 }}>{t('site.machinesHint', 'A computer in the Cloud for what runs all the time')}</Text>
                  </View>
                  <Feather name="chevron-right" size={17} color={c.textGhost} />
                </Pressable>
              ) : null}
            </View>
          </>
        )}
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 16, marginBottom: 8 },
  body: { fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, maxWidth: '100%' },
  center: { paddingVertical: 24, alignItems: 'center' },
  live: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 4 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  icon: { padding: 4 },
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 46 },
  input: { flex: 1, fontSize: 15, paddingVertical: 10 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, minHeight: 48, marginTop: 16, paddingHorizontal: 16 },
  primaryText: { color: '#fff', fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  secondary: { alignSelf: 'center', paddingVertical: 12 },
  foot: { fontSize: 12.5, textAlign: 'center', marginTop: 4 },
  more: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 18, paddingTop: 6 },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
});
