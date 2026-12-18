/**
 * A SERVER room's PARTICIPANTS in its info sheet (round 36 S10, round 39 R6):
 * the room's assistants (always, even before they wrote), then the people who
 * wrote there — not every member of the server — newest first, 20 at a time.
 * Tap → their profile.
 */
import MiniAvatar from '../../ui/MiniAvatar';
import { useServerMembers } from '../../../services/server/serverSync';
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import Skeleton from '../../ui/Skeleton';
import { roomPeople } from '../../../services/server/serverSync';
import { linkedInstance } from '../../../services/server/instances';
import { messageStore } from '../../../db/store';
import { peopleFromMessages } from '../../../features/rooms/roomPeople';
import { peopleOf, loadPeople } from '../../../features/rooms/participantsStore';


// The room's people (round 49): the same kept list as the participants bar — shown at once, paged by 20.


export default function ServerRoomPeople({ room, visible, theme, t, onOpen, assistants = [], onOpenAssistant }) {
  const c = theme.colors;
  const [list, setList] = useState(() => peopleOf(room?.id)?.people || null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const sync = room?.sync;
  // Their pictures and colours: the server's member list has them (round 45 M2).
  const members = useServerMembers(sync?.serverId || null);
  const pics = React.useMemo(() => new Map((members || []).map(m => [m.id, m])), [members]);
  const load = useCallback(async (offset) => {
    if (!sync) return;
    setBusy(true);
    try {
      const r = await loadPeople(room.id, (o, l) => roomPeople(sync.instanceId, sync.roomId, { offset: o, limit: l }), offset ? (peopleOf(room.id)?.people?.length || offset) : 0);
      setList(() => {
        let next = r.people || [];
        // You wrote here (this phone has your messages) but the page has not got you yet: you too.
        const me = linkedInstance(sync.instanceId);
        if (!offset && me?.accountId && !next.some(p => p.id === me.accountId)) {
          const mine = peopleFromMessages(messageStore.snapshot(room.id)?.data, me).find(p => p.id === me.accountId);
          if (mine) next = [...next, mine];
        }
        return next;
      });
      setMore(!!r.more);
    } catch {
      // Not reachable: what it showed last, else who wrote among the messages here.
      setList(cur => cur || peopleOf(room.id)?.people || peopleFromMessages(messageStore.snapshot(room.id)?.data, linkedInstance(sync.instanceId)));
    } finally { setBusy(false); }
  }, [sync?.instanceId, sync?.roomId, room?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (visible) load(0); }, [visible, load]);
  if (!sync?.serverId) return null;
  return (
    <View style={{ gap: 6 }}>
      <Text style={[st.label, { color: c.textSecondary }]}>{t('room.info.participants', 'Participants')}{list ? ` · ${list.length + assistants.length}${more ? '+' : ''}` : ''}</Text>
      <View style={[st.card, { backgroundColor: c.bgElevated }]}>
        {assistants.map((a, i) => (
          <Pressable key={`a:${a.userId}`} onPress={() => onOpenAssistant?.(a)}
            style={({ pressed }) => [st.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }, pressed && { opacity: 0.7 }]}>
            <MiniAvatar uri={a.avatarUri || null} icon={a.avatarIcon || 'zap'} color={a.avatarColor || c.llm} name={a.displayName} id={a.userId} size={30} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '600', color: c.textPrimary }} numberOfLines={1}>{a.displayName}</Text>
              <Text style={{ fontSize: 12, color: c.textGhost }}>{t('room.info.assistant', 'Assistant')}</Text>
            </View>
          </Pressable>
        ))}
        {list === null && <View style={{ padding: 8 }}><Skeleton.Rows rows={3} rowH={44} avatar={30} avatarRadius={15} /></View>}
        {list?.length === 0 && !assistants.length && <Text style={{ padding: 14, color: c.textGhost }}>{t('room.info.noPeople', 'Nobody has written here yet.')}</Text>}
        {(list || []).map((p0, j) => { const i = j + assistants.length;
          // You (round 50): your account on this host as the participants bar shows it — never a
          // "Guest" name the host kept from before you set one.
          const meInst = linkedInstance(sync.instanceId);
          const isMe = !!meInst?.accountId && p0.id === meInst.accountId;
          const myName = meInst?.displayName && !/^guest$/i.test(meInst.displayName) ? meInst.displayName : (meInst?.handle ? `@${meInst.handle}` : p0.displayName);
          const p = isMe ? { ...p0, displayName: myName, handle: meInst?.handle || p0.handle } : p0;
          return (
          <Pressable key={p.id} onPress={() => onOpen({ accountId: p.id, name: p.displayName || `@${p.handle}`, handle: p.handle, instanceId: sync.instanceId })}
            style={({ pressed }) => [st.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }, pressed && { opacity: 0.7 }]}>
            <MiniAvatar uri={pics.get(p.id)?.avatarUri || null} color={pics.get(p.id)?.color || null} name={p.displayName || p.handle} id={p.id} size={30} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '600', color: c.textPrimary }} numberOfLines={1}>{p.displayName || `@${p.handle}`}{isMe ? ` · ${t('call.you', 'You')}` : ''}</Text>
              <Text style={{ fontSize: 12, color: c.textGhost }} numberOfLines={1}>{[p.handle ? `@${p.handle}` : null, Number.isFinite(p.messages) ? t('room.info.messagesN', '{{n}} message(s)', { n: p.messages }) : null].filter(Boolean).join(' · ')}</Text>
            </View>
          </Pressable>
        ); })}
        {more && (
          <Pressable onPress={() => load(list.length)} disabled={busy} style={[st.more, { borderTopColor: c.border }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color={c.accent} /> : <Text style={{ color: c.accent, fontWeight: '700' }}>{t('common.showMore', 'Show more')}</Text>}
          </Pressable>
        )}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 8 },
  card: { borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9 },
  av: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  more: { height: 44, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth },
});
