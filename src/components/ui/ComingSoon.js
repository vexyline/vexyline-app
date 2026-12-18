/**
 * "Coming soon" — for accounts (create / sign in) until the server exists.
 * A panel for inside a sheet, and a ready-made sheet.
 *
 * It replaced buttons that LOGGED A GUEST OUT (and reset onboarding) with
 * nowhere to sign in to — everything on this phone stays as it is.
 */
import React, { memo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from './BottomSheet';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';

export const ComingSoonPanel = memo(function ComingSoonPanel({ onDone, what }) {
  const theme = useTheme();
  const t = useT();
  const c = theme.colors;
  return (
    <View style={st.panel}>
      <View style={[st.badge, { backgroundColor: c.accentMuted, borderColor: c.accentDim }]}>
        <Feather name="clock" size={22} color={c.accent} />
      </View>
      <Text style={[st.title, { color: c.textPrimary }]}>{t('soon.title', 'Accounts are on their way')}</Text>
      <Text style={[st.body, { color: c.textSecondary }]}>
        {what || t('soon.body', 'Creating an account and signing in will arrive with sync across devices. Until then everything works on this phone, without an account — nothing is lost.')}
      </Text>
      <View style={st.points}>
        {[
          ['smartphone', t('soon.p1', 'Your rooms, Library and assistants stay on this phone')],
          ['refresh-cw', t('soon.p2', 'When accounts arrive, you can bring them along')],
        ].map(([icon, text]) => (
          <View key={icon} style={st.point}>
            <Feather name={icon} size={14} color={c.textGhost} />
            <Text style={[st.pointTxt, { color: c.textSecondary }]}>{text}</Text>
          </View>
        ))}
      </View>
      <Pressable onPress={onDone} style={({ pressed }) => [st.btn, { backgroundColor: c.accent }, pressed && { opacity: 0.88 }]}>
        <Text style={[st.btnTxt, { color: c.bgBase }]}>{t('soon.ok', 'Got it')}</Text>
      </Pressable>
    </View>
  );
});

export default function ComingSoonSheet({ visible, onClose, inline = false }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.52} expandable={false} inline={inline}>
      <ComingSoonPanel onDone={onClose} />
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  panel: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24, gap: 12 },
  badge: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 19, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  points: { alignSelf: 'stretch', gap: 8, marginTop: 4 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pointTxt: { flex: 1, fontSize: 13 },
  btn: { alignSelf: 'stretch', height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  btnTxt: { fontSize: 15, fontWeight: '700' },
});
