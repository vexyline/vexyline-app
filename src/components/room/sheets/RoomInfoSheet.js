/**
 * RoomInfoSheet — conversation profile.
 *
 * Fixes vs the inline version that lived in RoomScreen:
 *  - `Image` and `Alert` were used but never imported (Alert is gone entirely).
 *  - Sheet background now comes from the sheet itself (bgSurface), so it no
 *    longer matches the chat background. Cards inside use bgElevated.
 *  - Title + rename control moved into the header; the avatar block below is
 *    just the avatar, no duplicated name.
 *  - The whole header is inside BottomSheet's drag area.
 *  - Copying the room code shows inline feedback instead of an Alert.
 */
import MiniAvatar from '../../ui/MiniAvatar';
import ServerRoomPeople from './ServerRoomPeople';
import RoomMediaSection from './RoomMediaSection';
import { t as tx } from '../../../i18n';
import FastImage from '../../ui/FastImage';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import GatheredSection from './GatheredSection';
import ConfirmDialogService from '../../ui/ConfirmDialogService';
import * as Clipboard from 'expo-clipboard';

import { useTheme } from '../../../theme';
import { useT } from '../../../i18n/useT';
import BottomSheet from '../../ui/BottomSheet';
import { useSelector } from 'react-redux';
import { AvatarPickerBody } from '../AvatarPicker';
import ImageViewer from '../../common/ImageViewer';
import AssistantStats from '../../assistants/AssistantStats';

const styleCache = new WeakMap();

const EMPTY_LIST = [];

function makeStyles(theme) {
  let s = styleCache.get(theme);
  if (!s) { s = build(theme); styleCache.set(theme, s); }
  return s;
}

const NO_POSTS = [];
/**
 * What assistants posted INTO this room from other rooms, and FROM it to others (round 55):
 * sent, declined, expired — with who decided. Newest first, the last 20.
 */
function RoomPostsAudit({ roomId, theme }) {
  const posts = useSelector(st => st.rooms?.posts || NO_POSTS);
  const mine = posts.filter(p => p.toRoomId === roomId || p.fromRoomId === roomId).slice(0, 20);
  if (!mine.length) return null;
  const c = theme.colors;
  const label = { sent: tx('room.posts.sent', 'sent'), pending: tx('room.posts.pending', 'waiting for you'), declined: tx('room.posts.declined', 'declined'), expired: tx('room.posts.expired', 'expired'), cancelled: tx('room.posts.cancelled', 'cancelled') };
  return (
    <View style={{ marginTop: 18, gap: 8 }}>
      <Text style={{ fontSize: 12, fontWeight: '700', color: c.textGhost, letterSpacing: 0.4 }}>{tx('room.posts.title', 'POSTS BY ASSISTANTS')}</Text>
      {mine.map(p => (
        <View key={p.id} style={{ gap: 2, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border }}>
          <Text style={{ fontSize: 12.5, color: c.textSecondary }} numberOfLines={1}>
            {p.toRoomId === roomId
              ? tx('room.posts.in', '{{who}} ← from «{{room}}»', { who: p.assistantName || tx('room.posts.anAssistant', 'An assistant'), room: p.fromTitle || '…' })
              : tx('room.posts.out', '{{who}} → to «{{room}}»', { who: p.assistantName || tx('room.posts.anAssistant', 'An assistant'), room: p.toTitle || '…' })}
            {' · '}{label[p.status] || p.status}{p.decidedBy ? ` · ${p.decidedBy === 'you' ? tx('room.posts.byYou', 'by you') : p.decidedBy}` : ''}
          </Text>
          <Text style={{ fontSize: 13, color: c.textPrimary }} numberOfLines={2}>{p.text || '—'}</Text>
          <Text style={{ fontSize: 11, color: c.textGhost }}>{new Date(p.at).toLocaleString()}{p.entryIds?.length ? ` · ${tx('room.posts.entries', '{{n}} attachment(s)', { n: p.entryIds.length })}` : ''}</Text>
        </View>
      ))}
    </View>
  );
}

export default function RoomInfoSheet({
  visible,
  onClose,
  onClosed,
  room,
  participants,
  onOpenParticipant,
  onRemoveAssistant,
  startInRename = false,
  onRename,
  onAvatarChange,
}) {
  const theme = useTheme();
  const t = useT();
  const s = makeStyles(theme);

  const [renaming,   setRenaming]   = useState(false);
  const [nameInput,  setNameInput]  = useState('');
  const [showAvatar, setShowAvatar] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [copied,     setCopied]     = useState(false);
  // A participant opens as the NEXT PAGE of this same sheet (‹ back), not a
  // second sheet on top (round 30 E4).
  const [page, setPage] = useState(null);   // null | the assistant's record
  const contacts = useSelector(st => st.contacts?.contacts) || EMPTY_LIST;
  const syncHost = useSelector(st => (room?.sync?.instanceId ? (st.instances?.list || []).find(i => i.id === room.sync.instanceId) : null));

  useEffect(() => {
    if (!visible) return;
    setNameInput(room?.title || '');
    setRenaming(startInRename);
    setCopied(false);
    setPage(null);
  }, [visible, startInRename, room?.title]);

  const commitRename = useCallback(() => {
    const next = nameInput.trim();
    if (next) onRename?.(next);
    setRenaming(false);
  }, [nameInput, onRename]);

  const copyCode = useCallback(async () => {
    if (!room?.code) return;
    await Clipboard.setStringAsync(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }, [room?.code]);

  if (!room) return null;

  const isServer = !!room.serverId;

  if (page) {
    const color = page.avatarColor || theme.colors.llm || theme.colors.accent;
    return (
      <BottomSheet visible={visible} onClose={onClose} onClosed={onClosed} snapTo={0.68} header={(
        <View style={s.header}>
          <Pressable onPress={() => setPage(null)} hitSlop={10} style={{ paddingRight: 8 }} accessibilityRole="button" accessibilityLabel={t('common.back', 'Back')}>
            <Feather name="chevron-left" size={22} color={theme.colors.textPrimary} />
          </Pressable>
          <View style={s.titleWrap}><Text style={s.title} numberOfLines={1}>{page.name}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10} style={s.closeBtn}>
            <Feather name="x" size={19} color={theme.colors.textSecondary} />
          </Pressable>
        </View>
      )}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <View style={s.avatarBlock}>
            <View style={[s.roomAvatar, { backgroundColor: page.avatarUri ? 'transparent' : color }]}>
              {page.avatarUri
                ? <FastImage source={{ uri: page.avatarUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                : <Feather name={page.avatarIcon || 'zap'} size={28} color="#fff" />}
            </View>
            <Text style={[s.meta, { color }]}>{page.isBuiltIn ? t('profile.builtIn', 'Built-in assistant') : t('rooms.assistant', 'Assistant')}</Text>
            {!!page.description && <Text style={[s.meta, { textAlign: 'center', paddingHorizontal: 12 }]}>{page.description}</Text>}
          </View>
          <View style={[s.card, { backgroundColor: theme.colors.bgElevated }]}>
            {!!onOpenParticipant && (
              <Pressable onPress={() => onOpenParticipant({ userId: page.id, isAssistant: true })} style={({ pressed }) => [s.participantRow, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                <Feather name="user" size={16} color={theme.colors.textSecondary} />
                <Text style={[s.pName, { marginLeft: 10 }]}>{t('room.info.fullProfile', 'Full profile, notes and stats')}</Text>
                <Feather name="chevron-right" size={16} color={theme.colors.textGhost} />
              </Pressable>
            )}
            {!!onRemoveAssistant && (
              <Pressable onPress={() => ConfirmDialogService.show({
                title: tx('room.ui.roomInfoSheet.removeTitle', 'Remove {{name}}?', { name: page.name }),
                message: tx('room.ui.roomInfoSheet.removeBody', 'It leaves this room; the messages stay.'),
                confirmLabel: tx('room.ui.roomInfoSheet.remove', 'Remove'), destructive: true,
                onConfirm: () => { onRemoveAssistant(page.id); setPage(null); },
              })} style={({ pressed }) => [s.participantRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border }, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                <Feather name="user-minus" size={16} color={theme.colors.danger} />
                <Text style={[s.pName, { marginLeft: 10, color: theme.colors.danger }]}>{t('room.info.removeFromRoom', 'Remove from this room')}</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </BottomSheet>
    );
  }

  const header = (
    <View style={s.header}>
      {renaming ? (
        <View style={[s.renameRow, { borderColor: theme.colors.borderStrong, backgroundColor: theme.colors.bgElevated }]}>
          <TextInput
            style={s.renameInput}
            value={nameInput}
            onChangeText={setNameInput}
            placeholder={t('room.info.newNamePlaceholder', 'Room name')}
            placeholderTextColor={theme.colors.textGhost}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={commitRename}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={tx('common.save', 'Save')} onPress={commitRename} hitSlop={8}>
            <Feather name="check" size={18} color={theme.colors.accent} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={tx('common.cancel', 'Cancel')}
            onPress={() => { setRenaming(false); setNameInput(room.title || ''); }}
            hitSlop={8}
          >
            <Feather name="x" size={18} color={theme.colors.textSecondary} />
          </Pressable>
        </View>
      ) : (
        <>
          <View style={s.titleWrap}>
            <Text style={s.title} numberOfLines={1}>
              {room.title || t('room.info.untitled', 'Room')}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={tx('common.rename', 'Rename')} onPress={() => setRenaming(true)} hitSlop={10} style={s.editBtn}>
              <Feather name="edit-2" size={14} color={theme.colors.textSecondary} />
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10} style={s.closeBtn}>
            <Feather name="x" size={19} color={theme.colors.textSecondary} />
          </Pressable>
        </>
      )}
    </View>
  );

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={onClosed}
      snapTo={0.68}
      header={showAvatar ? null : header}
    >
      {/* Its look, edited IN this sheet (round 43 S1) — Cancel / Done go back. */}
      {showAvatar ? (
        <AvatarPickerBody
          onClose={() => setShowAvatar(false)}
          currentIcon={room.avatarIcon}
          currentColor={room.avatarColor}
          currentPhotoUri={null}
          allowPhoto={false}   // photos are for assistants, not rooms
          onSelect={onAvatarChange}
        />
      ) : (
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {/* Avatar */}
        <View style={s.avatarBlock}>
          <Pressable
            onPress={() => (room.avatarUri ? setViewerOpen(true) : setShowAvatar(true))}
            onLongPress={() => setShowAvatar(true)}
            style={[s.roomAvatar, { backgroundColor: room.avatarColor || theme.colors.accentMuted }]}
          >
            {room.avatarUri ? (
              <FastImage source={{ uri: room.avatarUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : room.avatarIcon ? (
              <Feather name={room.avatarIcon} size={28} color="#fff" />
            ) : (
              <Text style={s.roomAvatarText}>{(room.title || '#')[0].toUpperCase()}</Text>
            )}
            <View style={s.avatarEditBadge}>
              <Feather name="edit-2" size={10} color="#fff" />
            </View>
          </Pressable>

          {!!room.code && (
            <Pressable
              style={[s.codePill, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}
              onPress={copyCode}
              hitSlop={6}
            >
              <Feather name="hash" size={12} color={theme.colors.accentDim} />
              <Text style={s.code}>{room.code}</Text>
              <Feather
                name={copied ? 'check' : 'copy'}
                size={11}
                color={copied ? theme.colors.accent : theme.colors.textGhost}
              />
            </Pressable>
          )}

          <Text style={s.meta}>
            {/* Kept in sync = synced, whatever the room started as (round 82: a room synced with
                Vexyline Cloud said "On this device"). */}
            {isServer
              ? t('room.info.server', 'Server room')
              : room.sync
                ? (syncHost?.mode === 'hosted' ? t('room.info.syncedCloud', 'Synced with Vexyline Cloud') : t('room.info.syncedWith', 'Synced with {{host}}', { host: syncHost?.name || t('room.info.aHost', 'a host') }))
                : t('room.info.local', 'On this device')}
            {room.createdAt ? ` · ${new Date(room.createdAt).toLocaleDateString()}` : ''}
          </Text>
        </View>

        {/* Participants */}
        <GatheredSection roomId={room?.id} theme={theme} visible={visible} />

        {/* A server room lists who took part, not every member (round 39 R6). */}
        {!isServer && (<>
        <Text style={s.sectionLabel}>
          {t('room.info.participants', 'Participants')} · {(participants || []).length}
        </Text>
        <View style={[s.card, { backgroundColor: theme.colors.bgElevated }]}>
          {(participants || []).map((p, i) => (
            // An assistant opens its profile (Back returns here); people
            // have no profile yet.
            <Pressable
              key={p.userId || i}
              onPress={() => {
                // Round 132: a server's assistant opens as the server's (RoomScreen), not a same-id one here.
                const a = !p.serverOnly && contacts.find(x => x.id === p.userId && x.type === 'assistant');
                if (a) setPage(a); else onOpenParticipant?.(p);
              }}
              style={({ pressed }) => [
                s.participantRow,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
                pressed && { opacity: 0.7 },
              ]}
            >
              {/* Their picture (round 45 M2), else an icon / letter on their colour. */}
              <MiniAvatar uri={p.avatarUri || null} icon={p.isAssistant ? (p.avatarIcon || 'zap') : null} color={p.avatarColor || null} name={p.displayName} id={p.userId} />
              <Text style={s.pName} numberOfLines={1}>{p.displayName || tx('room.ui.roomInfoSheet.unknown', 'Unknown')}</Text>
              {!!p.lastDetectedLang && (
                <Text style={s.pLang}>{p.lastDetectedLang}</Text>
              )}
              {p.isHost && (
                <View style={[s.hostBadge, { backgroundColor: theme.colors.accentMuted }]}>
                  <Text style={[s.hostTxt, { color: theme.colors.accent }]}>
                    {t('room.info.host', 'host')}
                  </Text>
                </View>
              )}
              {p.isAssistant && !!onRemoveAssistant && (
                <Pressable
                  onPress={() => ConfirmDialogService.show({
                    title: tx('room.ui.roomInfoSheet.removeTitle', 'Remove {{name}}?', { name: p.displayName }),
                    message: tx('room.ui.roomInfoSheet.removeBody', 'It leaves this room; the messages stay.'),
                    confirmLabel: tx('room.ui.roomInfoSheet.remove', 'Remove'), destructive: true,
                    onConfirm: () => onRemoveAssistant(p.userId),
                  })}
                  hitSlop={10}
                  accessibilityLabel={tx('room.ui.roomInfoSheet.removeDisplaynameFromThisConversation', 'Remove {{displayName}} from this room', { displayName: p.displayName })}
                  style={{ padding: 4, marginLeft: 6 }}
                >
                  <Feather name="user-minus" size={16} color={theme.colors.textGhost} />
                </Pressable>
              )}
            </Pressable>
          ))}
        </View>
        </>)}
        {/* A server room: the people who wrote there (paged). */}
        <ServerRoomPeople room={room} visible={visible} theme={theme} t={t} onOpen={(person) => onOpenParticipant?.({ person })}
          assistants={(participants || []).filter(p => p.isAssistant)}
          onOpenAssistant={(p) => { const a = contacts.find(x => x.id === p.userId && x.type === 'assistant'); if (a) setPage(a); else onOpenParticipant?.(p); }} />
        {/* What was shared here, a tab per kind (round 84). */}
        {!!room.id && <RoomMediaSection roomId={room.id} visible={visible} theme={theme} t={t} onClose={onClose} />}
        {!!room.id && <AssistantStats roomId={room.id} />}
        {!!room.id && <RoomPostsAudit roomId={room.id} theme={theme} />}
      </ScrollView>
      )}

      {!!room.avatarUri && (
        <ImageViewer
          visible={viewerOpen}
          onClose={() => setViewerOpen(false)}
          source={{ uri: room.avatarUri }}
        />
      )}
    </BottomSheet>
  );
}

function build(theme) {
  return StyleSheet.create({
    header: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12,
    },
    titleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { fontSize: 17, fontWeight: '700', color: theme.colors.textPrimary, flexShrink: 1 },
    editBtn: { padding: 2 },
    closeBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
    renameRow: {
      flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10,
      borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8,
    },
    renameInput: { flex: 1, fontSize: 15, color: theme.colors.textPrimary, padding: 0 },

    scroll: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
    avatarBlock: { alignItems: 'center', gap: 10, paddingVertical: 8 },
    roomAvatar: {
      width: 76, height: 76, borderRadius: 24,
      alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    roomAvatarText: { fontSize: 28, fontWeight: '700', color: '#fff' },
    avatarEditBadge: {
      position: 'absolute', bottom: 4, right: 4,
      width: 20, height: 20, borderRadius: 10,
      backgroundColor: 'rgba(0,0,0,0.6)',
      alignItems: 'center', justifyContent: 'center',
    },
    codePill: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
      borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 5,
    },
    code: {
      fontSize: 13, fontFamily: theme.typography.fontFamilyMono,
      fontWeight: '600', letterSpacing: 1, color: theme.colors.textSecondary,
    },
    meta: { fontSize: 12, color: theme.colors.textGhost, textAlign: 'center' },

    sectionLabel: {
      fontSize: 11, fontWeight: '700', color: theme.colors.textGhost,
      letterSpacing: 0.6, paddingTop: 12, paddingBottom: 6, paddingLeft: 4,
    },
    card: { borderRadius: 14, overflow: 'hidden' },
    participantRow: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      paddingHorizontal: 12, paddingVertical: 11,
    },
    pAvatar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
    pInit: { fontSize: 14, fontWeight: '700', color: '#fff' },
    pName: { flex: 1, fontSize: 14, color: theme.colors.textPrimary },
    pLang: { fontSize: 11, color: theme.colors.textGhost },
    hostBadge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
    hostTxt: { fontSize: 10, fontWeight: '700' },
  });
}
