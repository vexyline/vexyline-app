/**
 * Shared chrome for the top bars: rooms list, a room, settings pages.
 *
 * RoomTopBar set the visual language (36pt pills, 18pt Feather icons in
 * textSecondary, a rounded chip for the title) but kept it in the room's
 * style sheet, so every other bar re-invented it at a different size. These
 * are the same primitives, theme-cached the same way SettingsPage does it.
 *
 * Height is fixed at HEADER_H in `bar`. Never size a bar intrinsically —
 * it measures after the title text resolves and you get a visible jump.
 */
import { t as tx } from '../../i18n';
import React, { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Logo from '../brand/Logo';
import { LogoOrCall } from './CallMark';
import { useSpace, setSpace } from '../../features/servers/spaceStore';
import ServerAvatar from '../servers/ServerAvatar';
import { useAppLock } from '../security/useAppLock';
import { lockNow } from '../../services/security/appLock';
import { HEADER_H } from '../../features/rooms/roomsStyles';

export const BAR = {
  icon: 18,      // Feather size inside a pill
  pill: 40,      // pill diameter
  radius: 24,    // pill + chip corner
  gap: 4,        // between header icons (was 8)
  avatar: 26,    // avatar / icon badge inside a title chip — every header
  logo: 28,      // the brand mark at the start of a tab header
};

/** The logo at the start of a tab header: one size, tucked close to the title. */
export const LOGO_STYLE = { marginLeft: 2, marginRight: -2 };   // with BAR.gap 4: 4pt to the title
const SPACE_AVATAR_STYLE = { marginLeft: 0, marginRight: -4, marginVertical: -2 };

const cache = new WeakMap();
export function barStyles(theme) {
  let s = cache.get(theme);
  if (!s) { s = build(theme); cache.set(theme, s); }
  return s;
}

// badge (round 122): a count on the button's corner (what waits for you); 0 / null shows nothing.
export function PillButton({ theme, icon, label, onPress, tint, disabled, badge = null }) {
  const s = barStyles(theme);
  const n = Number(badge) || 0;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={n ? `${label} (${n})` : label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [s.pillBtn, pressed && s.pressed, disabled && s.disabled]}
    >
      <Feather name={icon} size={BAR.icon} color={tint || theme.colors.textSecondary} />
      {n > 0 && (
        <View pointerEvents="none" style={[s.badgeDot, { backgroundColor: theme.colors.accent, borderColor: theme.colors.bgBase }]}>
          <Text style={[s.badgeNum, { color: theme.colors.bgBase }]} numberOfLines={1}>{n > 9 ? '9+' : String(n)}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Rounded chip that holds a title (+ optional leading avatar). */
export function TitleChip({ theme, children, onPress, accessibilityLabel }) {
  const st = barStyles(theme);
  if (!onPress) return <View style={st.titleChip}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [st.titleChip, pressed && { opacity: 0.7 }]}
      dataSet={{ windowDrag: '' }}   // round 172: a wide title — on the desktop a press that moves drags the window
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </Pressable>
  );
}

/**
 * The standard screen header: back pill, a title chip with a coloured icon
 * badge, title and subtitle, optional actions on the right. The same shape as
 * the room and artifact headers — use this instead of hand-assembling a bar,
 * so every screen's header matches.
 */
export function ScreenHeader({
  theme, onBack, title, subtitle, icon, iconColor, onTitlePress, right, backLabel = 'Back',
}) {
  const st = barStyles(theme);
  const c = theme.colors;
  const tint = iconColor || c.accent;
  return (
    <View style={st.bar}>
      {!!onBack && <PillButton theme={theme} icon="chevron-left" label={backLabel} onPress={onBack} />}
      <TitleChip theme={theme} onPress={onTitlePress} accessibilityLabel={title}>
        {!!icon && (
          <View style={[st.badge, { backgroundColor: `${tint}22` }]}>
            <Feather name={icon} size={11} color={tint} />
          </View>
        )}
        <View style={st.chipText}>
          <Text style={st.titleText} numberOfLines={1} accessibilityRole="header">{title}</Text>
          {!!subtitle && <Text style={[st.kindText, { color: tint }]} numberOfLines={1}>{subtitle}</Text>}
        </View>
      </TitleChip>
      {!!right && <View style={st.actions}>{right}</View>}
    </View>
  );
}

/**
 * The header of a TAB ROOT (Conversations, Notebook, Settings) in its default
 * state: a large plain title and actions on the right. Pushed screens use
 * ScreenHeader instead.
 */
export function TabHeader({ theme, title, right }) {
  const st = barStyles(theme);
  const lockOn = useAppLock().enabled;
  const space = useSpace({ now: true });
  if (space) return <SpaceBrand theme={theme} space={space} right={right} />;
  return (
    <View style={st.bar}>
      <LogoOrCall size={BAR.logo} theme={theme} style={LOGO_STYLE}><Logo size={BAR.logo} theme={theme} style={LOGO_STYLE} /></LogoOrCall>
      {/* fontSize + marginLeft as on Rooms and Notebook: the same gap after the logo. */}
      <Text style={[st.plainTitle, { fontSize: 22, marginLeft: 4 }]} numberOfLines={1} accessibilityRole="header">{title}</Text>
      {!!right && <View style={st.actions}>{lockOn && <LockButton theme={theme} onPress={lockNow} />}
      {right}</View>}
    </View>
  );
}

/**
 * A tab header inside a SERVER (features/servers/spaceStore): the server's
 * avatar and name where the logo and the tab's title were, and ✕ to leave
 * server mode. The same on Rooms, Notebook and Settings.
 */
/** The server's avatar and name — where the logo and the tab title go. */
export function SpaceMark({ theme, space, onPress }) {
  const st = barStyles(theme);
  // The SAME box and gap as the logo + tab title, so the name starts where
  // "Rooms" / "Notebook" / "Settings" start (round 33 S5); tap → server info.
  return (
    <Pressable onPress={onPress} disabled={!onPress} hitSlop={6} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' }}
      // Round 172: it spans the bar — on the desktop a press that moves drags the window (WindowFrame).
      dataSet={{ windowDrag: '' }}
      accessibilityRole="button" accessibilityLabel={tx('servers.info.open', 'About {{name}}', { name: space.name })}>
      {/* A round avatar looks smaller than the logo at the same size (round 41
          M3): 4pt larger, its margins taking it back so the name stays put. */}
      {/* In a call (round 46 K6): the call instead of the server's avatar. */}
      {/* The call mark the same size as on the normal header (round 47 K13). */}
      <LogoOrCall size={BAR.logo} theme={theme} style={LOGO_STYLE}>
        <ServerAvatar server={space} size={BAR.logo + 4} style={SPACE_AVATAR_STYLE} status />
      </LogoOrCall>
      <Text style={[st.plainTitle, { fontSize: 22, marginLeft: 4 + BAR.gap }]} numberOfLines={1} accessibilityRole="header">{space.name}</Text>
    </Pressable>
  );
}

export function SpaceBrand({ theme, space, right = null, onExit }) {
  const st = barStyles(theme);
  const [info, setInfo] = useState(false);
  const navigation = useNavigation();
  return (
    <View style={st.bar}>
      <SpaceMark theme={theme} space={space} onPress={() => setInfo(true)} />
      {info && React.createElement(require('../servers/ServerInfoSheet').default, {   // eslint-disable-line global-require
        server: space, onClose: () => setInfo(false),
        onMembers: () => { setInfo(false); navigation.navigate('Settings', { screen: 'ServerPeople', params: { serverId: space.id }, initial: false }); },
      })}
      <View style={st.actions}>
        {right}
        <PillButton theme={theme} icon="x" label={tx('space.exit', 'Leave server mode')} onPress={onExit || (() => setSpace(null))} />
      </View>
    </View>
  );
}

function build(theme) {
  const c = theme.colors;
  return StyleSheet.create({
    badge: { width: BAR.avatar, height: BAR.avatar, borderRadius: BAR.avatar / 2, alignItems: 'center', justifyContent: 'center' },
    badgeDot: { position: 'absolute', top: 2, right: 2, minWidth: 16, height: 16, borderRadius: 8, borderWidth: 1.5, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
    badgeNum: { fontSize: 9.5, fontWeight: '700', lineHeight: 12 },
    bar: {
      height: HEADER_H,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 8,
      gap: BAR.gap,
    },
    pillBtn: {
      width: BAR.pill, height: BAR.pill, borderRadius: BAR.radius,
      alignItems: 'center', justifyContent: 'center',
    },
    pressed: { opacity: 0.6 },
    disabled: { opacity: 0.35 },

    titleChip: {
      flex: 1, minWidth: 0,
      flexDirection: 'row', alignItems: 'center',
      gap: 8,                       // was BAR.gap via the parent; now explicit
      minHeight: BAR.pill,          // was height — two lines need to grow
      borderRadius: BAR.radius,
      paddingHorizontal: 10, paddingVertical: 4,
      backgroundColor: c.bgElevated,
    },
    chipText: { flex: 1, minWidth: 0 },
    titleText: { fontSize: 15, lineHeight: 18, fontWeight: '600', color: c.textPrimary },
    kindText:  { fontSize: 11, lineHeight: 13, color: c.textGhost },

    /** Bare title, no chip — the rooms list root and settings pages. */
    plainTitle: { flex: 1, minWidth: 0, fontSize: 18, fontWeight: '700', color: c.textPrimary },
    plainSub: { fontSize: 12, marginTop: 1, color: c.textGhost },

    count: { flex: 1, fontSize: 16, fontWeight: '600', color: c.textPrimary },
    actions: { flexDirection: 'row', alignItems: 'center', gap: BAR.gap },   // buttons of different sizes line up

    field: {
      flex: 1, minWidth: 0, height: BAR.pill, borderRadius: BAR.radius,
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 12, gap: BAR.gap,
      backgroundColor: c.bgElevated,
    },
    input: { flex: 1, fontSize: 15, paddingVertical: 0, color: c.textPrimary },
  });
}


/** The header lock button: small and round, the lock glyph only. */
export function LockButton({ theme, onPress }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={tx('common.ui.barKit.lockTheApp', 'Lock the app')}
      style={({ pressed }) => [{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.7 }]}>
      <Feather name="lock" size={17} color={theme.colors.textSecondary} />
    </Pressable>
  );
}
