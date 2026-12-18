import React, { memo } from 'react';
import { Pressable, Text } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../i18n/useT';
import { useRoomsStyles } from '../../features/rooms/useRoomsStyles';

/** Pinned under the entity bar. When the bar collapses it rides up under the header. */
function GuestStrip({ onPress }) {
  const { s, theme } = useRoomsStyles();
  const t = useT();
  const c = theme.colors;

  return (
    <Pressable
      style={[s.guestStrip, { backgroundColor: c.accentMuted, borderColor: c.accentDim }]}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Feather name="cloud-off" size={12} color={c.accentDim} />
      {/* ONE line, always: the strip has a fixed slot in the list layout, and
          a longer (translated) text wrapped to two lines and overlapped it. */}
      <Text style={[s.guestTxt, { color: c.accent, flex: 1, minWidth: 0 }]} numberOfLines={1} ellipsizeMode="tail" adjustsFontSizeToFit minimumFontScale={0.85}>
        {t('rooms.onThisDeviceNow', 'Saved on this device')} · <Text style={s.guestCta}>{t('rooms.signInCta', 'Sign in to sync and meet people')}</Text>
      </Text>
    </Pressable>
  );
}

export default memo(GuestStrip);
