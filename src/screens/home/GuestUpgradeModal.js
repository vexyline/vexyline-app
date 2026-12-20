import { t as tx } from '../../i18n';
/**
 * GuestUpgradeSheet — shown when a guest taps "Sign up" from inside the app.
 *
 * Rebuilt on BottomSheet so it drags, expands and dismisses like every other
 * sheet. The old version was a bare Modal with a fake handle that didn't
 * respond to touch, a backdrop that only sometimes closed it, and every colour
 * hardcoded to the terminal palette — so it ignored the theme entirely.
 *
 * File name kept so existing `GuestUpgradeModal` imports keep working.
 */
import React, { useContext, useState, useEffect } from 'react';
import { NavigationContext } from '@react-navigation/native';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { ComingSoonPanel } from '../../components/ui/ComingSoon';
import BottomSheet from '../../components/ui/BottomSheet';

// What a HOST (a Vexyline server — yours or the hosted one) adds; the app works without one.
const BENEFITS = [
  { icon: 'users',      key: 'remote',     get label() { return tx('guest.benefits.servers', 'Servers with rooms to share with other people'); } },
  { icon: 'refresh-cw', key: 'sync',       get label() { return tx('guest.benefits.sync', 'Sync across your devices'); } },
  { icon: 'book',       key: 'notebook',   get label() { return tx('guest.benefits.notebookSync', 'Your Library and projects on every device (you choose what)'); } },
  { icon: 'shield',     key: 'own',        get label() { return tx('guest.benefits.own', 'Your own host keeps everything on your machine'); } },
];

/** Why the sheet opened (what was tapped) — its first line. */
const REASONS = {
  // Round 83 (asked for): a Vexyline Cloud account first — the reasons say so.
  contact: () => tx('guest.reason.contact2', 'Contacts live on your account: with a free Vexyline Cloud account you add people by their @handle, and they are on all your devices.'),
  server: () => tx('guest.reason.server2', 'A server lives on an account: create a free Vexyline Cloud account (or link a host of your own) and make one.'),
  join: () => tx('guest.reason.join', 'To join a server, open the invite link you were sent: it links this phone to its host too.'),
};

export default function GuestUpgradeSheet({ visible, onClose, reason = null, onLinkHost, onJoinInvite, onCloud }) {
  const theme = useTheme();
  const t = useT();
  const s = makeStyles(theme);

  // Round 64: Vexyline Cloud exists — sign in / sign up from inside the app (nothing local is lost).
  const [soon, setSoon] = useState(false);
  // Round 91: wherever it opens (the offline strip, Settings), it signs in — it said "Accounts are on
  // their way" when the screen gave no way.
  const nav = useContext(NavigationContext);
  const leaveGuestMode = () => {
    onClose?.();
    if (onCloud) { onCloud(); return; }
    if (nav) { setTimeout(() => nav.navigate('Tabs', { screen: 'Home', params: { screen: 'CloudLogin', initial: false } }), 250); return; }
    setSoon(true);
  };
  useEffect(() => { if (!visible) setSoon(false); }, [visible]);

  const header = (
    <View style={s.header}>
      <View style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" accessibilityLabel={tx('common.close', 'Close')} onPress={onClose} hitSlop={10} style={s.close}>
        <Feather name="x" size={19} color={theme.colors.textSecondary} />
      </Pressable>
    </View>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.85} header={header}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {/* ONE icon: in "coming soon" the panel's icon takes this place. */}
        {soon ? <ComingSoonPanel onDone={onClose} /> : (<>
        <View style={[s.iconWrap, { backgroundColor: theme.colors.accentMuted }]}>
          <Feather name="user-plus" size={26} color={theme.colors.accent} />
        </View>
        <Text style={s.title}>{t('guest.titleCloud', 'Your Vexyline account')}</Text>
        <Text style={s.subtitle}>
          {REASONS[reason]?.() || t('guest.subtitleCloud',
            'Everything works on this device without one. An account adds what needs more than one device or person — free to start.')}
        </Text>

        <View style={s.benefits}>
          {BENEFITS.map(b => (
            <View key={b.key} style={s.benefit}>
              <View style={[s.benefitIcon, { backgroundColor: theme.colors.bgElevated }]}>
                <Feather name={b.icon} size={14} color={theme.colors.accent} />
              </View>
              <Text style={s.benefitText}>{b.label}</Text>
            </View>
          ))}
        </View>

        {/* The whole story, as choices (round 33 H8): each says what it means. */}
        {[
          { id: 'cloud', icon: 'cloud', primary: true, title: t('guest.opt.cloud2', 'Sign in or create a Vexyline Cloud account'), body: t('guest.opt.cloudBody2', 'Free — contacts, servers, your rooms and Library on every device, Cloud models and search. Nothing to run yourself.'), run: leaveGuestMode },
          { id: 'invite', icon: 'mail', title: t('guest.opt.invite', 'I have an invite'), body: t('guest.opt.inviteBody', 'Someone invited you to their server: the link joins it and gives you an account on its host.'), run: () => { onClose?.(); onJoinInvite?.(); } },
          { id: 'host', icon: 'hard-drive', title: t('guest.opt.hostOwn', 'Use a host of your own'), body: t('guest.opt.hostBody', 'Your own (vexyline-server on a computer at home — everything stays on your machine) or one a friend or your team runs. Scan its QR code or paste its link.'), run: () => { onClose?.(); onLinkHost?.(); } },
          { id: 'stay', icon: 'smartphone', title: t('guest.opt.stay', 'Stay on this device'), body: t('guest.opt.stayBody', 'Everything keeps working here — rooms with assistants, the Library, apps. Nothing leaves this phone; connect any time later.'), run: onClose },
        ].map(o => (
          <Pressable key={o.id} onPress={o.run} accessibilityRole="button"
            style={({ pressed }) => [s.option, { borderColor: o.primary ? theme.colors.accent : theme.colors.border, backgroundColor: o.primary ? theme.colors.accentMuted : theme.colors.bgElevated }, pressed && { opacity: 0.85 }]}>
            <View style={[s.optionIcon, { backgroundColor: o.primary ? theme.colors.accent : theme.colors.bgBase }]}>
              <Feather name={o.icon} size={16} color={o.primary ? theme.colors.bgBase : theme.colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[s.optionTitle, { color: theme.colors.textPrimary }]}>{o.title}</Text>
              <Text style={[s.optionBody, { color: theme.colors.textSecondary }]}>{o.body}</Text>
            </View>
            <Feather name="chevron-right" size={16} color={theme.colors.textGhost} />
          </Pressable>
        ))}
        </>)}
      </ScrollView>
    </BottomSheet>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 4 },
    option: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, marginBottom: 8 },
    optionIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
    optionTitle: { fontSize: 15, fontWeight: '700' },
    optionBody: { fontSize: 12.5, lineHeight: 17 },
    close: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
    scroll: { paddingHorizontal: 24, paddingBottom: 32, alignItems: 'center' },
    iconWrap: {
      width: 58, height: 58, borderRadius: 29,
      alignItems: 'center', justifyContent: 'center', marginBottom: 14,
    },
    title: { fontSize: 20, fontWeight: '700', color: theme.colors.textPrimary, textAlign: 'center' },
    subtitle: {
      fontSize: 14, lineHeight: 20, textAlign: 'center',
      color: theme.colors.textSecondary, marginTop: 8, marginBottom: 22,
    },
    benefits: { alignSelf: 'stretch', gap: 12, marginBottom: 26 },
    benefit: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    benefitIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
    benefitText: { flex: 1, fontSize: 14, color: theme.colors.textPrimary },
    primaryBtn: {
      alignSelf: 'stretch', borderRadius: 14, paddingVertical: 15,
      alignItems: 'center', marginBottom: 8,
    },
    primaryTxt: { fontSize: 15, fontWeight: '700' },
    secondaryBtn: { paddingVertical: 12 },
    secondaryTxt: { fontSize: 14, fontWeight: '500' },
    cancelBtn: { paddingVertical: 10 },
    cancelTxt: { fontSize: 13, color: theme.colors.textGhost },
  });
}
