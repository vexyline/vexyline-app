/**
 * ROOM INFO → what was shared (round 84, asked for — "like Telegram, a tab per type"): Media
 * (pictures and videos, a grid), Files, Voice (voice messages and audio) and Links. Read from this
 * device's messages when the sheet opens; tapping an item goes to its message in the room (a picture
 * opens large, a link opens in the browser — long-press goes to its message).
 */
import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import FastImage from '../../ui/FastImage';
import ImageViewer from '../../common/ImageViewer';
import { mediaRows } from '../../../db/messages';
import { groupMedia, MEDIA_TABS, hostOf } from '../../../features/room/roomShared';
import { useOpenMedia } from '../../../features/room/roomMedia';
import { fileName } from '../bubble/FileLinks';
import { openExternal } from '../../../utils/safeLink';

const PAGE = 60;
const ICON = { media: 'image', files: 'file', voice: 'mic', links: 'link' };
const when = (at) => { const d = new Date(at || 0); return Number.isNaN(d.getTime()) || !at ? '' : d.toLocaleDateString(); };
const mmss = (ms) => { const s = Math.round((ms || 0) / 1000); return s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''; };

function RoomMediaSection({ roomId, visible, theme, t, onClose }) {
  const c = theme.colors;
  const navigation = useNavigation();
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState('media');
  const [shown, setShown] = useState(PAGE);
  const [viewer, setViewer] = useState(null);
  const artifacts = useSelector(st => st.notebook?.artifacts);
  const { width } = useWindowDimensions();
  const openMedia = useOpenMedia();   // the room's own viewer (swipes through all of them), when here

  useEffect(() => {
    if (!visible || !roomId) return undefined;
    let live = true;
    mediaRows(roomId).then(r => { if (live) setRows(r); });
    return () => { live = false; };
  }, [visible, roomId]);

  const groups = useMemo(() => {
    const byId = new Map((artifacts || []).map(a => [a.id, a]));
    return groupMedia(rows || [], (id) => byId.get(id) || null);
  }, [rows, artifacts]);

  // The first tab that has something, when the sheet opens.
  useEffect(() => {
    if (!rows) return;
    if (!groups[tab]?.length) { const first = MEDIA_TABS.find(k => groups[k].length); if (first) setTab(first); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);
  useEffect(() => { setShown(PAGE); }, [tab]);

  if (!rows) return null;
  const total = MEDIA_TABS.reduce((n, k) => n + groups[k].length, 0);
  if (!total) return null;

  const label = (k) => ({
    media: t('room.media.media', 'Media'), files: t('room.media.files', 'Files'),
    voice: t('room.media.voice', 'Voice'), links: t('room.media.links', 'Links'),
  })[k];
  const goTo = (messageId) => { onClose?.(); navigation.setParams({ focusMessageId: messageId }); };
  const list = groups[tab].slice(0, shown);
  const cell = Math.floor((Math.min(width, 640) - 32 - 8) / 3);

  return (
    <View>
      <Text style={[st.label, { color: c.textGhost }]}>{t('room.media.title', 'Shared')} · {total}</Text>
      <View style={st.tabs} accessibilityRole="tablist">
        {MEDIA_TABS.filter(k => groups[k].length).map(k => {
          const on = k === tab;
          return (
            <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={[st.tab, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentMuted : 'transparent' }]}>
              <Feather name={ICON[k]} size={13} color={on ? c.accent : c.textSecondary} />
              <Text style={[st.tabTxt, { color: on ? c.accent : c.textSecondary }]}>{`${label(k)} ${groups[k].length}`}</Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'media' ? (
        <View style={st.grid}>
          {list.map(it => {
            const pic = it.kind === 'image' ? it.a.uri : it.a.thumbUri || null;
            return (
              <Pressable key={it.key} style={[st.cell, { width: cell, height: cell, backgroundColor: c.bgElevated }]}
                onPress={() => {
                  if (openMedia && (it.a.artifactId || it.a.uri)) { onClose?.(); openMedia(it.a.artifactId || it.a.uri); }
                  else if (it.kind === 'image' && it.a.uri) setViewer(it.a.uri);
                  else goTo(it.messageId);
                }}
                onLongPress={() => goTo(it.messageId)} accessibilityRole="imagebutton"
                accessibilityLabel={it.kind === 'video' ? t('room.media.aVideo', 'Video') : t('room.media.aPicture', 'Picture')}>
                {pic ? <FastImage source={{ uri: pic }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
                {it.kind === 'video' && (
                  <View style={st.play}><Feather name="play" size={16} color="#fff" /></View>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={[st.card, { backgroundColor: c.bgElevated }]}>
          {list.map((it, i) => {
            const title = tab === 'links' ? hostOf(it.url)
              : tab === 'voice' ? (it.kind === 'voice' ? t('room.media.voiceNote', 'Voice message') : (it.a.title || t('room.media.audio', 'Audio')))
                : (it.a.title || fileName(it.a));
            const sub = tab === 'links' ? it.url
              : [it.from, when(it.at), tab === 'voice' ? mmss(it.a.durationMillis) : null].filter(Boolean).join(' · ');
            return (
              <Pressable key={it.key}
                onPress={() => (tab === 'links' ? openExternal(it.url) : goTo(it.messageId))}
                onLongPress={() => goTo(it.messageId)}
                style={({ pressed }) => [st.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }, pressed && { opacity: 0.7 }]}>
                <View style={[st.icon, { backgroundColor: c.accentMuted }]}>
                  <Feather name={tab === 'links' ? 'link' : tab === 'voice' ? (it.kind === 'voice' ? 'mic' : 'music') : it.kind === 'artifact' ? 'book-open' : 'file'} size={15} color={c.accent} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={1}>{title}</Text>
                  {!!sub && <Text style={[st.sub, { color: c.textGhost }]} numberOfLines={1}>{sub}</Text>}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      {groups[tab].length > shown && (
        <Pressable onPress={() => setShown(n => n + PAGE)} style={st.more} accessibilityRole="button">
          <Text style={{ color: c.accent, fontWeight: '600' }}>{t('room.media.more', 'Show more')}</Text>
        </Pressable>
      )}
      {!!viewer && <ImageViewer visible onClose={() => setViewer(null)} source={{ uri: viewer }} />}
    </View>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, paddingTop: 12, paddingBottom: 6, paddingLeft: 4 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 8 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  tabTxt: { fontSize: 12.5, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  cell: { borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  play: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  icon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14.5, fontWeight: '600' },
  sub: { fontSize: 12, marginTop: 1 },
  more: { alignItems: 'center', paddingVertical: 10 },
});

export default memo(RoomMediaSection);
