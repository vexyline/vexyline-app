/**
 * APPROVALS (round 121) — what your assistants asked to do, from every host: run a command, post in
 * another room, or a decision. Approve and the host does it (and tells the room); reject and nothing
 * runs. The same answer is on the notification's buttons. Unanswered ones expire after a day.
 */
import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { useSelector } from 'react-redux';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import Feather from '@expo/vector-icons/Feather';
import SettingsPage from '../components/settings/SettingsPage';
import { SectionHeader, Footnote } from '../components/settings/SettingsPrimitives';
import { notify } from '../ui/notifyStore';
import { serverText } from '../services/server/protocol';
import { useTheme } from '../theme';
import { useT } from '../i18n/useT';
import { approvalsState, onApprovals, refreshApprovals, decideApproval, localRoomOf, inServer } from '../features/approvals/approvals';

const useApprovals = () => useSyncExternalStore(onApprovals, approvalsState, approvalsState);

function ago(iso, t) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return t('approvals.now', 'just now');
  if (m < 60) return t('approvals.minutes', '{{n}} min ago', { n: m });
  const h = Math.round(m / 60);
  return h < 24 ? t('approvals.hours', '{{n}} h ago', { n: h }) : new Date(iso).toLocaleDateString();
}

function Card({ a, roomTitle, c, t, onAnswer, busy, mono }) {
  const pending = a.state === 'pending';
  const icon = a.kind === 'command' ? 'terminal' : a.kind === 'post' ? 'send' : 'help-circle';
  const stateText = { approved: t('approvals.approved', 'Approved'), rejected: t('approvals.rejected', 'Rejected'), expired: t('approvals.expired', 'Expired — nothing was done') }[a.state];
  return (
    <View style={[st.card, { backgroundColor: c.bgElevated, borderColor: pending ? c.accent : c.border }]}>
      <View style={st.head}>
        <Feather name={icon} size={16} color={pending ? c.accent : c.textGhost} />
        <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={3}>{a.title}</Text>
      </View>
      <Text style={[st.meta, { color: c.textGhost }]} numberOfLines={1}>
        {[roomTitle, ago(a.createdAt, t)].filter(Boolean).join(' · ')}
      </Text>
      {!!a.what?.command && (
        <View style={[st.code, { backgroundColor: c.bgBase, borderColor: c.border }]}>
          <Text selectable style={[st.mono, { color: c.textPrimary, fontFamily: mono }]}>{a.what.command}</Text>
          {!!a.what.cwd && <Text style={[st.meta, { color: c.textGhost }]}>{t('approvals.in', 'in {{dir}}', { dir: a.what.cwd })}</Text>}
        </View>
      )}
      {!!a.what?.text && (
        <View style={[st.code, { backgroundColor: c.bgBase, borderColor: c.border }]}>
          <Text style={[st.meta, { color: c.textGhost }]}>{t('approvals.postIn', 'Posts in {{room}}:', { room: a.what.roomTitle || '' })}</Text>
          <Text selectable style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20 }}>{a.what.text}</Text>
        </View>
      )}
      {!!a.detail && !a.what?.command && <Text style={{ color: c.textSecondary, fontSize: 13.5, lineHeight: 19 }}>{a.detail}</Text>}
      {pending ? (
        <View style={st.row}>
          <Pressable disabled={busy} onPress={() => onAnswer(a, false)} accessibilityRole="button"
            style={({ pressed }) => [st.btn, { borderColor: c.border, opacity: pressed || busy ? 0.6 : 1 }]}>
            <Text style={{ color: c.textPrimary, fontSize: 15 }}>{t('approvals.reject', 'Reject')}</Text>
          </Pressable>
          <Pressable disabled={busy} onPress={() => onAnswer(a, true)} accessibilityRole="button"
            style={({ pressed }) => [st.btn, { backgroundColor: c.accent, borderColor: c.accent, opacity: pressed || busy ? 0.75 : 1 }]}>
            {busy ? <ActivityIndicator size="small" color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontSize: 15, fontWeight: '700' }}>{t('approvals.approve', 'Approve')}</Text>}
          </Pressable>
        </View>
      ) : (
        <Text style={{ color: a.state === 'approved' ? c.accent : c.textGhost, fontSize: 13 }} numberOfLines={4}>
          {stateText}{a.result && a.state === 'approved' ? ` — ${a.result}` : ''}
        </Text>
      )}
    </View>
  );
}

export default function ApprovalsScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const { items: everyItem, loading, at } = useApprovals();
  const rooms = useSelector(s => s.rooms?.rooms);
  // Round 122: from a server's Autonomy — only what was asked in its rooms.
  const serverId = useRoute().params?.serverId || null;
  const items = React.useMemo(() => inServer(everyItem, rooms, serverId), [everyItem, rooms, serverId]);
  const [busy, setBusy] = useState(null);
  useFocusEffect(useCallback(() => { refreshApprovals(); }, []));
  useEffect(() => { const i = setInterval(() => refreshApprovals(), 60000); return () => clearInterval(i); }, []);
  const answer = useCallback(async (a, approve) => {
    setBusy(a.id);
    try {
      await decideApproval({ id: a.id, approve, instanceId: a.instanceId });
      notify({ kind: 'ok', icon: approve ? 'check' : 'x', text: approve ? t('approvals.doneApproved', 'Approved: {{title}}', { title: a.title }) : t('approvals.doneRejected', 'Rejected: {{title}}', { title: a.title }) });
    } catch (e) {
      notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) });
    } finally { setBusy(null); }
  }, [t]);
  const pending = items.filter(a => a.state === 'pending');
  const done = items.filter(a => a.state !== 'pending');
  const nameOf = (a) => localRoomOf(rooms, a.instanceId, a.room)?.title || '';
  return (
    <SettingsPage title={t('approvals.title', 'Approvals')} subtitle={t('approvals.rowHint', 'What assistants asked to do')} icon="check-square">
      {loading && !at && <ActivityIndicator style={{ marginTop: 24 }} color={c.accent} />}
      {!!at && !pending.length && (
        <Footnote>{t('approvals.empty', 'Nothing is waiting. When an assistant needs your OK — a command, a post in another room, a decision — it shows here and on your phone, with Approve and Reject.')}</Footnote>
      )}
      {!!pending.length && <SectionHeader title={t('approvals.waiting', 'Waiting for you')} />}
      <View style={st.list}>
        {pending.map(a => <Card key={`${a.instanceId}:${a.id}`} a={a} roomTitle={nameOf(a)} c={c} t={t} onAnswer={answer} busy={busy === a.id} mono={theme.typography?.fontFamilyMono} />)}
      </View>
      {!!done.length && <SectionHeader title={t('approvals.recent', 'Answered')} />}
      <View style={st.list}>
        {done.map(a => <Card key={`${a.instanceId}:${a.id}`} a={a} roomTitle={nameOf(a)} c={c} t={t} onAnswer={answer} busy={false} mono={theme.typography?.fontFamilyMono} />)}
      </View>
      <Footnote>{t('approvals.how', 'Approved ones are carried out by the host — also while this phone sleeps — and the room hears the result. Unanswered ones expire after a day; nothing runs without your approval.')}</Footnote>
    </SettingsPage>
  );
}

const st = StyleSheet.create({
  list: { gap: 12, paddingHorizontal: 16 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  head: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  title: { flex: 1, fontSize: 15.5, fontWeight: '600', lineHeight: 21 },
  meta: { fontSize: 12.5 },
  code: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4 },
  mono: { fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', gap: 10, marginTop: 4 },
  btn: { flex: 1, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
