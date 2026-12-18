/**
 * Report (round 61): pick why, add a line if you want, send. Mounted once
 * (RootNavigator); opened with openReport() from a message's menu or a profile.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { notify } from '../../ui/notifyStore';
import { serverText } from '../../services/server/protocol';
import { useReportTarget, closeReport, sendReport, REPORT_REASONS } from '../../services/moderation/report';

const ICON = { spam: 'mail', abuse: 'frown', sexual: 'eye-off', violence: 'alert-octagon', illegal: 'shield-off', other: 'more-horizontal' };

export default function ReportSheet() {
  const what = useReportTarget();
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (what) { setReason(null); setNote(''); setBusy(false); } }, [what]);
  if (!what) return null;

  const label = {
    spam: t('report.reason.spam', 'Spam or a scam'),
    abuse: t('report.reason.abuse', 'Harassment or hate'),
    sexual: t('report.reason.sexual', 'Sexual content'),
    violence: t('report.reason.violence', 'Violence or self-harm'),
    illegal: t('report.reason.illegal', 'Something illegal'),
    other: t('report.reason.other', 'Something else'),
  };
  const title = what.kind === 'message' ? t('report.title.message', 'Report this message')
    : what.kind === 'user' ? t('report.title.user', 'Report this person')
      : what.kind === 'server' ? t('report.title.server', 'Report this server')
        : what.kind === 'entry' ? t('report.title.app', 'Report this app')
          : what.kind === 'assistant' ? t('report.title.assistant', 'Report this assistant') : t('report.title.other', 'Report');

  const send = async () => {
    if (!reason || busy) return;
    setBusy(true);
    try {
      const r = await sendReport(what, reason, note);
      notify({ kind: 'ok', icon: 'flag', text: r?.already ? t('report.already', 'You already reported this — it is being looked at') : t('report.sent', 'Reported. Thank you — the staff will look at it.') });
      closeReport();
    } catch (e) {
      notify({ kind: 'error', icon: 'alert-triangle',
        text: e?.code === 'not_cloud' ? t('report.notCloud', 'Only what is on Vexyline Cloud can be reported') : e?.code === 'offline' ? t('report.offline', 'Vexyline Cloud is not reachable right now — try again in a moment') : serverText(e) });
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible onClose={closeReport} snapTo={0.78} avoidKeyboard eager
      header={<Text style={[st.title, { color: c.textPrimary }]}>{title}</Text>}>
      <View style={st.pad}>
        <View style={[st.card, { backgroundColor: c.bgElevated }]}>
          {REPORT_REASONS.map((r, i) => (
            <Pressable key={r} onPress={() => setReason(r)} accessibilityRole="radio" accessibilityState={{ selected: reason === r }}
              style={[st.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
              <Feather name={ICON[r]} size={17} color={reason === r ? c.accent : c.textSecondary} />
              <Text style={{ flex: 1, fontSize: 15, color: c.textPrimary }}>{label[r]}</Text>
              <Feather name={reason === r ? 'check-circle' : 'circle'} size={18} color={reason === r ? c.accent : c.textGhost} />
            </Pressable>
          ))}
        </View>
        <TextInput
          value={note} onChangeText={setNote} multiline maxLength={500}
          placeholder={t('report.note', 'Anything to add? (optional)')} placeholderTextColor={c.textGhost}
          style={[st.note, { backgroundColor: c.bgElevated, color: c.textPrimary }]}
        />
        <Pressable onPress={send} disabled={!reason || busy} accessibilityRole="button"
          style={({ pressed }) => [st.cta, { backgroundColor: reason ? c.danger : c.bgElevated }, pressed && { opacity: 0.85 }]}>
          {busy ? <ActivityIndicator color="#fff" />
            : <Text style={{ color: reason ? '#fff' : c.textGhost, fontWeight: '800', fontSize: 15 }}>{t('report.send', 'Send report')}</Text>}
        </Pressable>
        <Text style={{ fontSize: 12, color: c.textGhost, textAlign: 'center' }}>
          {what.kind === 'message'
            ? t('report.privacy', 'The staff see what you reported and the two messages before it — not the rest of the room.')
            : t('report.privacyOther', 'The staff of Vexyline Cloud see what you reported and your note.')}
        </Text>
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '800', textAlign: 'center', paddingBottom: 10 },
  pad: { paddingHorizontal: 16, gap: 12, paddingBottom: 12 },
  card: { borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 50 },
  note: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, minHeight: 64, maxHeight: 110, fontSize: 14.5, textAlignVertical: 'top' },
  cta: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
