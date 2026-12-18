/**
 * An assistant asks before running a command (services/approvals.js): the
 * machine, the exact command, Approve / Deny. Once answered it shows the
 * outcome. Only you see it.
 */
import { t as tx } from '../../../i18n';
import React, { memo, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { View, Text, Pressable, StyleSheet } from 'react-native';
// The gesture handler's ScrollView, as in CodeBlock: inside the bubble (which
// handles taps and long-presses) a plain one lost the touch and never scrolled.
import { ScrollView } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import { answerApproval } from '../../../services/approvals';

const PREVIEW = 6;

/**
 * The command, compact: monospace, PREVIEW lines, long lines scrolling
 * sideways (not wrapping), Show all / Show less, Copy. It used to show the
 * whole command as selectable text: a long script made the bubble huge and
 * the selection fought the list's scrolling.
 */
function CommandBlock({ text, theme }) {
  const c = theme.colors;
  const lines = String(text || '').split('\n');
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const shown = all ? lines : lines.slice(0, PREVIEW);
  return (
    <View style={[st.cmdWrap, { backgroundColor: c.bgBase }]}>
      {/* Expanded: a bounded box that scrolls both ways, not a bubble taller than the screen. */}
      <ScrollView style={all ? st.cmdTall : null} nestedScrollEnabled scrollEnabled={all} showsVerticalScrollIndicator={all}>
        <ScrollView horizontal nestedScrollEnabled directionalLockEnabled showsHorizontalScrollIndicator={false}>
          <Text style={[st.cmd, { color: c.textPrimary }]}>{shown.join('\n')}</Text>
        </ScrollView>
      </ScrollView>
      <View style={st.cmdBar}>
        {lines.length > PREVIEW ? (
          <Pressable hitSlop={8} onPress={() => setAll(v => !v)}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: c.accent }}>
              {all ? tx('room.ui.approvalCard.showLess', 'Show less') : tx('room.ui.approvalCard.showAll', 'Show all {{n}} lines', { n: lines.length })}
            </Text>
          </Pressable>
        ) : <View />}
        <Pressable hitSlop={8} onPress={() => { Clipboard.setStringAsync(String(text || '')).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1200); }}
          accessibilityLabel={tx('room.ui.approvalCard.copy', 'Copy the command')}>
          <Feather name={copied ? 'check' : 'copy'} size={13} color={copied ? c.accent : c.textGhost} />
        </Pressable>
      </View>
    </View>
  );
}

/** A post to another room (round 56): the message as it will read — wrapped text, not a command. */
function MessageBlock({ text, entries, theme }) {
  const c = theme.colors;
  return (
    <View style={[st.cmdWrap, { backgroundColor: c.bgBase, padding: 10, gap: 6 }]}>
      <Text style={{ fontSize: 14, lineHeight: 20, color: c.textPrimary }}>{text}</Text>
      {!!entries?.length && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Feather name="paperclip" size={12} color={c.textGhost} />
          <Text style={{ flex: 1, fontSize: 12, color: c.textGhost }} numberOfLines={2}>{entries.join(', ')}</Text>
        </View>
      )}
    </View>
  );
}

function ApprovalCard({ approval, theme }) {
  const c = theme.colors;
  const pending = approval.status === 'pending';
  const post = approval.kind === 'post';
  const state = { approved: ['check-circle', c.accent, approval.kind === 'post' ? tx('room.ui.approvalCard.sent', 'Sent') : 'Approved'], denied: ['x-circle', c.danger, approval.kind === 'post' ? tx('room.ui.approvalCard.notSent', 'Not sent') : 'Denied'], expired: ['clock', c.textGhost, approval.kind === 'post' ? tx('room.ui.approvalCard.expiredPost', 'Expired — not sent') : 'Expired — not run'], cancelled: ['slash', c.textGhost, 'Withdrawn — the reply was stopped'] }[approval.status];
  return (
    <View style={[st.card, { borderColor: pending ? c.warning || '#E0A100' : c.border, backgroundColor: c.bgElevated }]}>
      <View style={st.head}>
        <Feather name={post ? 'edit-3' : 'terminal'} size={14} color={c.textSecondary} />
        <Text style={[st.title, { color: c.textPrimary }]} numberOfLines={2}>{approval.title}</Text>
      </View>
      {post ? <MessageBlock text={approval.detail} entries={approval.meta?.entries} theme={theme} /> : <CommandBlock text={approval.detail} theme={theme} />}
      {pending ? (
        <View style={st.row}>
          <Pressable onPress={() => answerApproval(approval.id, false)} style={({ pressed }) => [st.btn, { borderColor: c.border }, pressed && { opacity: 0.7 }]}>
            <Text style={{ color: c.textSecondary, fontWeight: '700' }}>{tx('room.ui.approvalCard.deny', 'Deny')}</Text>
          </Pressable>
          <Pressable onPress={() => answerApproval(approval.id, true)} style={({ pressed }) => [st.btn, { backgroundColor: c.accent, borderColor: c.accent }, pressed && { opacity: 0.85 }]}>
            <Text style={{ color: c.bgBase, fontWeight: '800' }}>{post ? tx('room.ui.approvalCard.send', 'Send') : tx('room.ui.approvalCard.approveAndRun', 'Approve and run')}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={st.head}>
          <Feather name={state?.[0] || 'info'} size={14} color={state?.[1] || c.textGhost} />
          <Text style={{ fontSize: 12.5, color: state?.[1] || c.textGhost }}>{state?.[2] || approval.status}</Text>
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 10, marginTop: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 13.5, fontWeight: '600' },
  cmdWrap: { borderRadius: 8, overflow: 'hidden' },
  cmd: { fontFamily: 'monospace', fontSize: 12.5, padding: 10 },
  cmdTall: { maxHeight: 280 },
  cmdBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, paddingBottom: 8 },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end' },
  btn: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, height: 38, alignItems: 'center', justifyContent: 'center' },
});

export default memo(ApprovalCard);
