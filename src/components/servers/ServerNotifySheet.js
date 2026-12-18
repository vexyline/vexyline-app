/**
 * Notifications for a whole server (round 36 S8; round 37 N2): mute it for a
 * while, ONLY WHEN MENTIONED (@you or @everyone), and whether notifications
 * from this host show the message text. Kept on this phone AND told to the
 * host (services/notify/hostNotify), so a closed app is not pushed either.
 */
import { Toggle } from '../settings/SettingsPrimitives';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import BottomSheet from '../ui/BottomSheet';
import { NotifyView } from '../people/UserProfileSheet';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { usePeoplePrefs, mutedUntil, muteFor, unmute, isMuted, FOREVER } from '../../features/people/peoplePrefs';

function Line({ c, label, hint, value, onChange }) {
  return (
    <View style={st.row}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: c.textPrimary }}>{label}</Text>
        <Text style={{ fontSize: 12.5, color: c.textGhost }}>{hint}</Text>
      </View>
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

export default function ServerNotifySheet({ server, onClose }) {
  const c = useTheme().colors;
  const t = useT();
  usePeoplePrefs();
  const key = `server:${server.id}`;
  const mentions = `mentions:${server.id}`;
  const preview = `preview:${server.instanceId}`;
  const set = (k, on) => (on ? muteFor(k, FOREVER) : unmute(k));
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.75} eager>
      <NotifyView c={c} t={t} name={server.name} keyName={key} until={mutedUntil(key)} />
      <View style={st.more}>
        <Line c={c} label={t('servers.notify.mentions', 'Only when I\'m mentioned')} hint={t('servers.notify.mentionsHint', '@you or @everyone — other messages stay quiet')}
          value={isMuted(mentions)} onChange={(v) => set(mentions, v)} />
        <Line c={c} label={t('servers.notify.preview', 'Show the message text')} hint={t('servers.notify.previewHint', 'For every notification from this host; off: just "New message"')}
          value={!isMuted(preview)} onChange={(v) => set(preview, !v)} />
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  more: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
