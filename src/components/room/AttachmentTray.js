/**
 * What waits to go with the next message (features/room/attachments): photos,
 * videos, audio, documents, pasted text — nothing is sent on picking (round 38
 * M1). In a server room, with the right to add to its Library: "Save to the
 * Library" (and which folder), marked by the small book (M2).
 */
import FastImage from '../ui/FastImage';
import React, { memo, useMemo, useState } from 'react';
import { View, Pressable, Text, StyleSheet, ScrollView } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector } from 'react-redux';
import { usePendingAttachments, removePending, useSaveTo, setSaveTo } from '../../features/room/attachments';
import { can } from '../../services/server/serverSync';
import ActionSheet from '../ui/ActionSheet';

const EMPTY = [];

function SaveChip({ roomId, server, c, t }) {
  const pref = useSaveTo(roomId);
  const folders = useSelector(st => st.notebook?.folders || EMPTY);
  const mine = useMemo(() => folders.filter(f => f.serverId === server.id), [folders, server.id]);
  const [picking, setPicking] = useState(false);
  const folder = mine.find(f => f.id === pref.folderId) || null;
  return (
    <>
      <Pressable onPress={() => setSaveTo(roomId, { on: !pref.on })} onLongPress={() => setPicking(true)} delayLongPress={300}
        accessibilityRole="switch" accessibilityState={{ checked: pref.on }}
        accessibilityLabel={t('room.attach.saveTo', 'Also save to {{server}}\'s Library', { server: server.name })}
        style={[st.textChip, { borderColor: pref.on ? c.accent : c.border, backgroundColor: pref.on ? `${c.accent}1A` : c.bgElevated }]}>
        <Feather name="book" size={16} color={pref.on ? c.accent : c.textGhost} />
        <View style={{ maxWidth: 160 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: pref.on ? c.textPrimary : c.textSecondary }} numberOfLines={1}>
            {pref.on ? t('room.attach.savingTo', 'Into {{server}}\'s Library', { server: server.name }) : t('room.attach.saveOff', 'Not into the Library')}
          </Text>
          <Text style={{ fontSize: 11, color: c.textGhost }} numberOfLines={1} onPress={() => setPicking(true)}>
            {folder ? `/${folder.name}` : t('room.attach.folderTop', 'Top folder · hold to choose')}
          </Text>
        </View>
      </Pressable>
      <ActionSheet visible={picking} onClose={() => setPicking(false)} title={t('room.attach.whichFolder', 'Which folder of the Library?')}
        actions={[{ id: '__top', label: t('room.attach.top', 'The top folder'), icon: 'folder', run: () => { setSaveTo(roomId, { folderId: null, on: true }); setPicking(false); } },
          ...mine.map(f => ({ id: f.id, label: f.name, icon: 'folder', run: () => { setSaveTo(roomId, { folderId: f.id, on: true }); setPicking(false); } }))]} />
    </>
  );
}

function AttachmentTray({ roomId, theme, t, ask = true }) {
  const items = usePendingAttachments(roomId);
  const server = useSelector((st) => {
    const r = (st.rooms?.rooms || []).find(x => x.id === roomId);
    // Round 120: an encrypted room never offers the server's Library (a copy there is readable by the host).
    const sid = r && !r.e2e ? r.serverId : null;
    return sid ? (st.contacts?.servers || []).find(x => x.id === sid) || null : null;
  });
  if (!items.length) return null;
  const c = theme.colors;
  const chip = (a, icon, sub, label) => (
    <View key={a.artifactId} style={[st.textChip, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
      <Feather name={icon} size={16} color={c.accent} />
      <View style={{ maxWidth: 140 }}>
        <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{a.title}</Text>
        <Text style={{ fontSize: 11, color: c.textGhost }} numberOfLines={1}>{sub}</Text>
      </View>
      <Pressable onPress={() => removePending(roomId, a.artifactId)} hitSlop={8}
        style={[st.remove, { backgroundColor: c.bgElevated, borderColor: c.border }]} accessibilityLabel={label}>
        <Feather name="x" size={11} color={c.textSecondary} />
      </Pressable>
    </View>
  );
  return (
    // ONE line that scrolls sideways (many audio files used to wrap and push
    // the composer up), with room above for the ✕ badges (round 33 M7).
    <View style={[st.tray, { borderTopColor: c.border, backgroundColor: c.bgBase }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={st.row}>
      {!!server && can(server, 'EDIT_NOTEBOOK') && <SaveChip roomId={roomId} server={server} c={c} t={t} />}
      {items.map(a => (a.type === 'artifact' ? chip(a, 'file-text', a.pages ? t('room.attach.pages', '{{n}} page(s)', { n: a.pages }) : t('room.attach.document', 'Document'), t('room.attach.removeDoc', 'Remove document'))
        : a.type === 'audio' ? (
        // An audio file: a chip with its name (it plays from the message once sent).
        <View key={a.artifactId} style={[st.textChip, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
          <Feather name="music" size={16} color={c.accent} />
          <View style={{ maxWidth: 140 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{a.title}</Text>
            <Text style={{ fontSize: 11, color: c.textGhost }}>{t('room.attach.audio', 'Audio')}</Text>
          </View>
          <Pressable onPress={() => removePending(roomId, a.artifactId)} hitSlop={8}
            style={[st.remove, { backgroundColor: c.bgElevated, borderColor: c.border }]}
            accessibilityLabel={t('room.attach.removeAudio', 'Remove audio')}>
            <Feather name="x" size={11} color={c.textSecondary} />
          </Pressable>
        </View>
      ) : a.type === 'text' ? (
        // Pasted text: a chip, sent as a Notebook entry WITH your next message.
        <View key={a.artifactId} style={[st.textChip, { borderColor: c.border, backgroundColor: c.bgElevated }]}>
          <Feather name="file-text" size={16} color={c.accent} />
          <View style={{ maxWidth: 140 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{a.title}</Text>
            <Text style={{ fontSize: 11, color: c.textGhost }}>{t('room.attach.words', '{{n}} words', { n: a.words })}</Text>
          </View>
          <Pressable onPress={() => removePending(roomId, a.artifactId)} hitSlop={8}
            style={[st.remove, { backgroundColor: c.bgElevated, borderColor: c.border }]}
            accessibilityLabel={t('room.attach.removeText', 'Remove pasted text')}>
            <Feather name="x" size={11} color={c.textSecondary} />
          </Pressable>
        </View>
      ) : (
        <View key={a.artifactId} style={st.item}>
          {a.type === 'video' && !a.thumbUri
            ? <View style={[st.thumb, st.film, { borderColor: c.border, backgroundColor: c.bgElevated }]}><Feather name="film" size={18} color={c.textSecondary} /></View>
            : <FastImage source={{ uri: a.type === 'video' ? a.thumbUri : a.uri }} style={[st.thumb, { borderColor: c.border }]} />}
          {a.type === 'video' && <View style={st.play} pointerEvents="none"><Feather name="play" size={14} color="#fff" /></View>}
          <Pressable onPress={() => removePending(roomId, a.artifactId)} hitSlop={8}
            style={[st.remove, { backgroundColor: c.bgElevated, borderColor: c.border }]}
            accessibilityLabel={a.type === 'video' ? t('room.attach.removeVideo', 'Remove video') : t('room.attach.remove', 'Remove photo')}>
            <Feather name="x" size={11} color={c.textSecondary} />
          </Pressable>
        </View>
      )))}
      <Text style={[st.hint, { color: c.textGhost }]} numberOfLines={3}>
        {items.length > 2 ? t('room.attach.hintN', '{{n}} go with your next message', { n: items.length }) : (ask ? t('room.attach.hint', 'Goes with your next message. Ask what you want to know about it.') : t('room.attach.hintPeople', 'Goes with your next message.'))}
      </Text>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  tray: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8 },
  item: { width: 52, height: 52 },
  thumb: { width: 52, height: 52, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  film: { alignItems: 'center', justifyContent: 'center' },
  play: { position: 'absolute', left: 16, top: 16, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  // Round 150: narrow enough to be seen whole beside the Library chip and a photo on a phone.
  hint: { width: 150, fontSize: 12 },
  textChip: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 52, paddingHorizontal: 10, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
});

export default memo(AttachmentTray);
