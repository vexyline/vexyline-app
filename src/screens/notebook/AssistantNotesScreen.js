/**
 * Notes about you, for one assistant — in the Notebook.
 *
 * The notes stay where they live (assistant_memory in SQLite); this screen
 * reads and edits them in place, it doesn't copy them into artifacts. Grouped
 * by the categories the assistant's blueprint declares. Every note can be
 * edited, deleted, or followed back to the conversation it came from.
 *
 *   navigate('AssistantNotes', { assistantId, highlight?: [noteId] })
 */
import { instantBack } from '../../features/navigation/instantBack';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSelector, useStore } from 'react-redux';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import useScreenInsets from '../../navigation/useScreenInsets';
import { ScreenHeader } from '../../components/chrome/BarKit';
import AssistantAvatar from '../../components/assistants/AssistantAvatar';
import Skeleton from '../../components/ui/Skeleton';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { listMemory, addMemory, updateMemory, deleteMemory } from '../../db/snapshots';
import { roomOfMessage, getMessage } from '../../db/messages';
import MessageInfoSheet from '../../components/room/MessageInfoSheet';
import { onMemoryChanged, notifyMemoryChanged } from '../../services/context/memoryWriter';
import { blueprintOf } from '../../features/assistants/blueprint';
import { openRoomById } from '../../features/jobs/openJob';
import { t as tx } from '../../i18n';

export default function AssistantNotesScreen({ route, navigation }) {
  const theme = useTheme();
  const t = useT();
  // Opened over a conversation (root stack, route NotesAbout) there's no tab bar.
  const insets = useScreenInsets({ tabBar: route.name !== 'NotesAbout' });
  const store = useStore();
  const c = theme.colors;
  const s = makeStyles(theme);

  const assistantId = route.params?.assistantId;
  const userId = useSelector(st => st.auth.user?.id || st.auth.guestId || null);
  const highlight = useMemo(() => new Set(route.params?.highlight || []), [route.params?.highlight]);
  const assistant = useSelector(st => st.contacts.contacts.find(x => x.id === assistantId));
  const bp = useMemo(() => (assistant ? blueprintOf(assistant) : null), [assistant]);

  const [notes, setNotes] = useState(null);
  const [editing, setEditing] = useState(null);   // { id, text }
  const [adding, setAdding] = useState('');
  const [info, setInfo] = useState(null);   // the reply a note came from, for Message info

  const load = useCallback(() => {
    // Only THIS user's notes: assistant_memory is per user (a guest in a
    // shared room must not read the owner's notes, and vice versa).
    listMemory(assistantId, { userId }).then(rows => setNotes(rows || [])).catch(() => setNotes([]));
  }, [assistantId, userId]);

  useEffect(() => {
    // At once (the screen opens without an animation now): the skeleton
    // below holds the place for the few milliseconds the read takes.
    load();
    const off = onMemoryChanged(assistantId, load);
    return () => { off(); };
  }, [assistantId, load]);

  const groups = useMemo(() => {
    const tracks = bp?.tracks || [];
    const label = new Map(tracks.map(tr => [tr.key, tr.label]));
    const out = new Map(tracks.map(tr => [tr.key, []]));
    out.set('_other', []);
    (notes || []).forEach((n) => {
      const k = n.track && label.has(n.track) ? n.track : '_other';
      out.get(k).push(n);
    });
    return [...out.entries()]
      .filter(([, list]) => list.length)
      .map(([k, list]) => ({ key: k, label: k === '_other' ? t('notes.other', 'Other') : label.get(k), list }));
  }, [notes, bp, t]);

  const saveEdit = useCallback(async () => {
    const v = editing?.text?.trim();
    if (!editing) return;
    if (v) await updateMemory(editing.id, { text: v.slice(0, 200) });
    setEditing(null);
    notifyMemoryChanged(assistantId);
  }, [editing, assistantId]);

  const remove = useCallback((n) => {
    ConfirmDialogService.show({
      title: t('notes.deleteTitle', 'Delete this note?'),
      message: n.text,
      confirmLabel: t('common.delete', 'Delete'),
      destructive: true,
      onConfirm: async () => {
        await deleteMemory(n.id);
        notifyMemoryChanged(assistantId);
      },
    });
  }, [assistantId, t]);

  const add = useCallback(async () => {
    const v = adding.trim();
    if (!v) return;
    await addMemory({ assistantId, userId, text: v.slice(0, 200) });
    setAdding('');
    notifyMemoryChanged(assistantId);
  }, [adding, assistantId]);

  // How the note was made: the Message info of the reply it was written after
  // (model, provider, what the assistant saw and looked up).
  const openInfo = useCallback(async (n) => {
    const m = await getMessage(n.source_message_id).catch(() => null);
    if (m) setInfo(m);
    else {
      ConfirmDialogService.show({
        title: t('notes.sourceGone', 'Room not found'),
        message: t('notes.infoGone', 'The reply this note came from was deleted, so its generation info is gone too.'),
        confirmLabel: t('common.ok', 'OK'),
      });
    }
  }, [t]);

  const openSource = useCallback(async (n) => {
    const roomId = await roomOfMessage(n.source_message_id);
    if (!roomId || !openRoomById(navigation, store, roomId, { focusMessageId: n.source_message_id })) {
      ConfirmDialogService.show({
        title: t('notes.sourceGone', 'Room not found'),
        message: t('notes.sourceGoneBody', 'The room this note came from was deleted.'),
        confirmLabel: t('common.ok', 'OK'),
      });
    }
  }, [navigation, store, t]);

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      <ScreenHeader
        theme={theme}
        onBack={() => instantBack(navigation)}
        backLabel={t('common.back', 'Back')}
        title={t('notes.title', 'Notes about you')}
        subtitle={assistant?.name || t('notes.removed', 'Removed assistant')}
        icon="bookmark"
        iconColor={assistant?.avatarColor}
      />

      <ScrollView contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled">
        <View style={s.intro}>
          {!!bp && <AssistantAvatar icon={bp.avatarIcon} color={bp.avatarColor} uri={assistant?.avatarUri} size={40} />}
          <Text style={s.introTxt}>
            {t('notes.intro', 'What this assistant keeps about you between rooms. It reads these before answering. Edit or delete anything.')}
          </Text>
        </View>

        {notes === null && (
          // Loading: the shape of the list (a group label, a few notes).
          <View style={s.group}>
            <Skeleton.Block h={12} w={110} r={6} />
            <View style={{ height: 10 }} />
            <Skeleton.Rows rows={4} rowH={54} inset={0} />
          </View>
        )}

        {notes && !notes.length && (
          <Text style={s.empty}>
            {bp?.tracks?.length
              ? t('notes.empty', 'Nothing yet. Notes appear here as you talk.')
              : t('notes.noTracks', 'This assistant keeps no notes. Add categories in its settings to turn them on.')}
          </Text>
        )}

        {groups.map(g => (
          <View key={g.key} style={s.group}>
            <Text style={s.groupLabel}>{g.label}</Text>
            {g.list.map(n => (
              <View key={n.id} style={[s.note, highlight.has(n.id) && { borderColor: c.accent }]}>
                {editing?.id === n.id ? (
                  <TextInput
                    style={s.input}
                    value={editing.text}
                    onChangeText={text => setEditing({ id: n.id, text })}
                    onSubmitEditing={saveEdit}
                    onBlur={saveEdit}
                    autoFocus
                    multiline
                    maxLength={200}
                  />
                ) : (
                  <Pressable onPress={() => setEditing({ id: n.id, text: n.text })} style={{ flex: 1 }}>
                    <Text style={s.noteTxt}>{n.text}</Text>
                    <Text style={s.meta}>
                      {new Date(n.updated_at || n.created_at).toLocaleDateString()}
                    </Text>
                  </Pressable>
                )}
                {!!n.source_message_id && editing?.id !== n.id && (
                  <>
                    <Pressable onPress={() => openInfo(n)} hitSlop={8} accessibilityLabel={t('notes.genInfo', 'How this note was made')}>
                      <Feather name="info" size={15} color={c.textGhost} />
                    </Pressable>
                    <Pressable onPress={() => openSource(n)} hitSlop={8} accessibilityLabel={t('notes.openSource', 'Open room')}>
                      <Feather name="message-square" size={15} color={c.textGhost} />
                    </Pressable>
                  </>
                )}
                <Pressable onPress={() => remove(n)} hitSlop={8} accessibilityLabel={t('common.delete', 'Delete')}>
                  <Feather name="trash-2" size={15} color={c.textGhost} />
                </Pressable>
              </View>
            ))}
          </View>
        ))}

        <View style={s.addRow}>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={adding}
            onChangeText={setAdding}
            onSubmitEditing={add}
            placeholder={t('notes.addPlaceholder', 'Add a note yourself')}
            placeholderTextColor={c.textGhost}
            maxLength={200}
            returnKeyType="done"
          />
          <Pressable accessibilityRole="button" accessibilityLabel={tx('common.add', 'Add')} onPress={add} hitSlop={8} disabled={!adding.trim()}>
            <Feather name="plus" size={20} color={adding.trim() ? c.accent : c.textGhost} />
          </Pressable>
        </View>
      </ScrollView>

      {!!info && (
        <MessageInfoSheet
          visible={!!info} message={info} assistant={assistant} onClose={() => setInfo(null)}
          onOpenMessage={(m) => {
            if (!openRoomById(navigation, store, m.roomId, { focusMessageId: m.id })) {
              ConfirmDialogService.show({
                title: t('notes.sourceGone', 'Room not found'),
                message: t('notes.sourceGoneBody', 'The room this note came from was deleted.'),
                confirmLabel: t('common.ok', 'OK'),
              });
            }
          }}
        />
      )}
    </View>
  );
}

const cache = new WeakMap();
function makeStyles(theme) {
  let s = cache.get(theme);
  if (s) return s;
  const c = theme.colors;
  s = StyleSheet.create({
    container: { flex: 1, backgroundColor: c.bgBase },
    scroll: { padding: 16, gap: 18 },
    intro: { flexDirection: 'row', gap: 12, alignItems: 'center' },
    introTxt: { flex: 1, fontSize: 13, color: c.textSecondary, lineHeight: 18 },
    empty: { fontSize: 13, color: c.textGhost, textAlign: 'center', paddingVertical: 24 },
    group: { gap: 8 },
    groupLabel: { fontSize: 12, fontWeight: '700', color: c.textGhost, textTransform: 'uppercase', letterSpacing: 0.6 },
    note: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      backgroundColor: c.bgElevated, borderRadius: 12, padding: 12,
      borderWidth: 1, borderColor: 'transparent',
    },
    noteTxt: { fontSize: 14, color: c.textPrimary, lineHeight: 19 },
    meta: { fontSize: 11, color: c.textGhost, marginTop: 4 },
    input: {
      flex: 1, fontSize: 14, color: c.textPrimary, paddingVertical: 6,
      borderBottomWidth: 1, borderBottomColor: c.accent,
    },
    addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 6 },
  });
  cache.set(theme, s);
  return s;
}
