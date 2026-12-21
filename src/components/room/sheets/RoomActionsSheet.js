/**
 * RoomActionsSheet — renders the declarative action registry.
 * Supports one level of nesting (e.g. Invite → share / contacts / assistant).
 */
import { t as tx } from '../../../i18n';
import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, TextInput, FlatList, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../../theme';
import BottomSheet from '../../ui/BottomSheet';
import AssistantAvatar from '../../assistants/AssistantAvatar';
import { resolveRoomActions } from '../../../features/room/roomActions';
import MiniAvatar from '../../ui/MiniAvatar';
import { memberListsOn, useMembersVersion } from '../../../services/server/serverSync';
import { inviteToRoom } from '../../../services/server/roomSync';
import { linkedInstance } from '../../../services/server/instances';
import { invitablePeople } from '../../../features/rooms/invitePeople';
import { notify } from '../../../ui/notifyStore';

const SECTION_ORDER = ['primary', 'invite', 'danger'];

export default function RoomActionsSheet({ visible, onClose, context }) {
  const theme = useTheme();
  const s = makeStyles(theme);
  const [page, setPage] = useState(null); // null = root, else parent descriptor

  useEffect(() => { if (visible) setPage(null); }, [visible]);

  const rootItems = useMemo(
    () => (context ? resolveRoomActions(context) : []),
    [context]
  );

  const items = page ? page.resolvedChildren || [] : rootItems;

  // Page 'assistants' (Add an assistant): the list lives IN this sheet — a
  // second page, like navigating — pick one, then confirm with ✓. Opening a
  // second sheet over this one left it behind or blank.
  const [picked, setPicked] = useState(null);
  const [query, setQuery] = useState('');
  useEffect(() => { setPicked(null); setQuery(''); }, [page]);

  const onPick = useCallback((item) => {
    if (item.page === 'assistants' || item.page === 'people') { setPage(item); return; }
    if (item.resolvedChildren?.length) { setPage(item); return; }
    onClose();
    // let the sheet close animation start before the action fires
    requestAnimationFrame(() => item.run?.(context));
  }, [context, onClose]);

  const grouped = useMemo(() => {
    if (page) return [{ key: 'child', items }];
    return SECTION_ORDER
      .map(key => ({ key, items: items.filter(i => (i.section || 'primary') === key) }))
      .filter(g => g.items.length);
  }, [items, page]);

  const header = (
    <View style={s.header}>
      {page ? (
        <Pressable accessibilityRole="button" accessibilityLabel={tx('common.back', 'Back')} onPress={() => setPage(null)} hitSlop={10} style={s.headerBtn}>
          <Feather name="chevron-left" size={20} color={theme.colors.textSecondary} />
        </Pressable>
      ) : <View style={s.headerBtn} />}
      <Text style={s.title} numberOfLines={1}>
        {page ? page.resolvedLabel : (context?.room?.title || tx('room.ui.roomActionsSheet.conversation', 'Room'))}
      </Text>
      {page?.page === 'assistants' || page?.page === 'people' ? (
        <Pressable
          onPress={() => {
            if (!picked) return;
            onClose();
            if (page?.page === 'people') { requestAnimationFrame(() => invite(picked)); return; }
            requestAnimationFrame(() => context?.pickAssistant?.(picked));
          }}
          hitSlop={10}
          style={[s.headerBtn, { opacity: picked ? 1 : 0.35 }]}
          accessibilityLabel={page?.page === 'people' ? tx('room.ui.roomActionsSheet.inviteThem', 'Invite') : tx('room.ui.roomActionsSheet.addThisAssistant', 'Add this assistant')}
          disabled={!picked}
        >
          <Feather name="check" size={20} color={picked ? theme.colors.accent : theme.colors.textGhost} />
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10} style={s.headerBtn}>
          <Feather name="x" size={19} color={theme.colors.textSecondary} />
        </Pressable>
      )}
    </View>
  );

  const assistants = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (context?.assistants || []).filter(a => !q
      || (a.name || '').toLowerCase().includes(q) || (a.description || '').toLowerCase().includes(q));
  }, [context?.assistants, query]);

  // People you share a server with on this room's host (round 45 M3).
  const instanceId = context?.room?.sync?.instanceId || null;
  const membersV = useMembersVersion();
  const people = useMemo(() => (page?.page === 'people' && instanceId
    ? invitablePeople(memberListsOn(instanceId), linkedInstance(instanceId)?.accountId, context?.room?.guestIds || [], query)
    : []), [page, instanceId, membersV, context?.room?.guestIds, query]);   // eslint-disable-line react-hooks/exhaustive-deps
  const invite = useCallback(async (accountId) => {
    const name = people.find(p => p.id === accountId)?.name || '';
    try {
      await inviteToRoom(context?.room?.id, accountId);
      notify({ kind: 'ok', icon: 'user-check', text: tx('room.invite.done', '{{name}} is in this room now', { name }) });
    } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: tx('room.invite.failed', 'Could not invite {{name}}', { name }), detail: e?.message }); }
  }, [context?.room?.id, people]);

  // Round 178: the menu as tall as its rows (up to 0.9 of the screen) — at 0.62 its last rows (Clear
  // messages, Leave) sat under the screen's edge on most phones, found only by scrolling.
  const insets = useSafeAreaInsets();
  const rowCount = grouped.reduce((n, g) => n + g.items.length, 0);
  const mainSnap = Math.max(0.45, Math.min(0.9,
    (19 + 62 + rowCount * 57 + Math.max(0, grouped.length - 1) * 14 + 24 + insets.bottom) / Dimensions.get('window').height));
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      snapTo={page?.page === 'assistants' || page?.page === 'people' ? 0.75 : mainSnap}
      expandable={false}
      header={header}
    >
      {page?.page === 'people' ? (
        <View style={{ flex: 1 }}>
          {!instanceId ? (
            <Text style={{ fontSize: 13.5, color: theme.colors.textSecondary, paddingHorizontal: 20, lineHeight: 19 }}>
              {tx('room.invite.needsSync', 'People join through a host: sync this room with one first (⋯ → Sync with host). Then you can invite anyone you share a server with there.')}
            </Text>
          ) : (
            <>
              <View style={[s.search, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}>
                <Feather name="search" size={15} color={theme.colors.textGhost} />
                <TextInput style={{ flex: 1, fontSize: 14, color: theme.colors.textPrimary }} value={query} onChangeText={setQuery}
                  placeholder={tx('room.invite.search', 'Search people')} placeholderTextColor={theme.colors.textGhost} />
              </View>
              <FlatList
                data={people}
                keyExtractor={p => p.id}
                initialNumToRender={12}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={s.scroll}
                ListEmptyComponent={(
                  <Text style={{ fontSize: 13.5, color: theme.colors.textGhost, textAlign: 'center', paddingTop: 16 }}>
                    {tx('room.invite.nobody', 'Nobody to invite yet — people you share a server with on this host appear here.')}
                  </Text>
                )}
                renderItem={({ item: p }) => {
                  const on = picked === p.id;
                  return (
                    <Pressable disabled={p.inRoom} onPress={() => setPicked(p.id)}
                      style={({ pressed }) => [s.pickRow, on && { backgroundColor: `${theme.colors.accent}18` }, (pressed || p.inRoom) && { opacity: p.inRoom ? 0.5 : 0.8 }]}>
                      <MiniAvatar uri={p.avatarUri} color={p.color} id={p.id} name={p.name} size={34} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[s.label, { color: theme.colors.textPrimary }]} numberOfLines={1}>
                          {p.name}{p.inRoom ? `  · ${tx('room.invite.inRoom', 'in this room')}` : ''}
                        </Text>
                        <Text style={{ fontSize: 12.5, color: theme.colors.textGhost }} numberOfLines={1}>
                          {[p.handle ? `@${p.handle}` : null, p.via.join(', ')].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <View style={[s.radio, { borderColor: on ? theme.colors.accent : theme.colors.border }]}>
                        {on && <View style={[s.radioDot, { backgroundColor: theme.colors.accent }]} />}
                      </View>
                    </Pressable>
                  );
                }}
              />
            </>
          )}
        </View>
      ) : page?.page === 'assistants' ? (
        <View style={{ flex: 1 }}>
          {(context?.assistants || []).length >= 6 && (
            <View style={[s.search, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}>
              <Feather name="search" size={15} color={theme.colors.textGhost} />
              <TextInput
                style={{ flex: 1, fontSize: 14, color: theme.colors.textPrimary }}
                value={query}
                onChangeText={setQuery}
                placeholder={tx('room.ui.roomActionsSheet.searchAssistants', 'Search assistants')}
                placeholderTextColor={theme.colors.textGhost}
              />
            </View>
          )}
          <FlatList
            data={assistants}
            keyExtractor={a => a.id}
            initialNumToRender={10}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.scroll}
            renderItem={({ item: a }) => {
              const on = picked === a.id;
              const current = context?.room?.assistantId === a.id;
              return (
                <Pressable
                  onPress={() => setPicked(a.id)}
                  style={({ pressed }) => [s.pickRow, on && { backgroundColor: `${theme.colors.accent}18` }, pressed && { opacity: 0.8 }]}
                >
                  <AssistantAvatar icon={a.avatarIcon || 'zap'} color={a.avatarColor || theme.colors.llm} uri={a.avatarUri} size={34} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.label, { color: theme.colors.textPrimary }]} numberOfLines={1}>
                      {a.name}{current ? '  · in this room' : ''}
                    </Text>
                    {!!a.description && (
                      <Text style={{ fontSize: 12.5, color: theme.colors.textGhost }} numberOfLines={1}>{a.description}</Text>
                    )}
                  </View>
                  <View style={[s.radio, { borderColor: on ? theme.colors.accent : theme.colors.border }]}>
                    {on && <View style={[s.radioDot, { backgroundColor: theme.colors.accent }]} />}
                  </View>
                </Pressable>
              );
            }}
          />
        </View>
      ) : (
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {grouped.map(group => (
          <View key={group.key} style={[s.group, { backgroundColor: theme.colors.bgElevated }]}>
            {group.items.map((item, i) => (
              <Pressable
                key={item.id}
                style={({ pressed }) => [
                  s.row,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
                  pressed && { backgroundColor: theme.colors.bgBase },
                ]}
                onPress={() => onPick(item)}
              >
                <View style={[
                  s.icon,
                  { backgroundColor: item.danger ? theme.colors.danger + '1F' : theme.colors.bgBase },
                ]}>
                  <Feather
                    name={item.icon}
                    size={16}
                    color={item.danger ? theme.colors.danger : theme.colors.textSecondary}
                  />
                </View>
                <Text style={[
                  s.label,
                  { color: item.danger ? theme.colors.danger : theme.colors.textPrimary },
                ]}>
                  {item.resolvedLabel}
                </Text>
                {!!item.resolvedChildren?.length && (
                  <Feather name="chevron-right" size={16} color={theme.colors.textGhost} />
                )}
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>
      )}
    </BottomSheet>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 12, paddingTop: 6, paddingBottom: 12,
    },
    headerBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
    pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12 },
    radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
    radioDot: { width: 10, height: 10, borderRadius: 5 },
    search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 6, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 40 },
    title: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '600', color: theme.colors.textPrimary },
    scroll: { paddingHorizontal: 14, paddingBottom: 24, gap: 14 },
    group: { borderRadius: 14, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 13 },
    icon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
    label: { flex: 1, fontSize: 15 },
  });
}
