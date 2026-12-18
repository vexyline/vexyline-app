/**
 * Where approvals and autonomy show up: the rooms header's Autonomy button with the count of what
 * waits for you (round 122 — was a strip over the rooms), and rows in Settings. Autonomy and
 * Approvals are pages of the Rooms and Settings tabs (round 122): the tab bar stays.
 */
import React, { useMemo, useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import { Row } from '../../components/settings/SettingsPrimitives';
import { PillButton } from '../../components/chrome/BarKit';
import { useT } from '../../i18n/useT';
import { approvalsState, onApprovals, inServer } from './approvals';

const usePending = () => useSyncExternalStore(onApprovals, () => approvalsState().pending, () => approvalsState().pending);

/**
 * How many wait for your OK — everywhere, or in one server's rooms (round 122). Pure parts in
 * approvals.js (inServer).
 */
export function usePendingApprovals(serverId = null) {
  const items = useSyncExternalStore(onApprovals, () => approvalsState().items, () => approvalsState().items);
  const rooms = useSelector(s => s.rooms?.rooms);
  return useMemo(() => inServer(items, rooms, serverId).filter(a => a.state === 'pending').length, [items, rooms, serverId]);
}

/**
 * Round 122 (asked): the way to Autonomy from the rooms list's header — yours, or inside a server
 * that server's — with the count of what waits for your OK on its corner. (Was a strip over the
 * rooms, which left a gap under the entity bar even with nothing waiting.)
 */
export function AutonomyButton({ theme, server = null }) {
  const t = useT();
  const navigation = useNavigation();
  const n = usePendingApprovals(server?.id || null);
  return (
    <PillButton theme={theme} icon="activity" badge={n}
      label={server ? t('autonomy.ofServer', 'Autonomy of {{name}}', { name: server.name }) : t('autonomy.title', 'Autonomy')}
      onPress={() => navigation.navigate('Autonomy', server ? { serverId: server.id } : undefined)} />
  );
}

// fromRoot: on a screen over the tabs (a room's Goals) — the Rooms tab's Approvals page.
export function ApprovalsRow({ fromRoot = false }) {
  const n = usePending();
  const t = useT();
  const navigation = useNavigation();
  return (
    <Row icon="check-square" label={t('approvals.title', 'Approvals')}
      value={n ? t('approvals.waitingN', '{{n}} waiting', { n }) : t('approvals.rowHint', 'What assistants asked to do')}
      onPress={() => (fromRoot ? navigation.navigate('Tabs', { screen: 'Home', params: { screen: 'Approvals', initial: false } }) : navigation.navigate('SettingsApprovals'))} />
  );
}


/** Round 121 (phase 6): every goal on every host, together. */
// serverId (round 122): a server's settings — its autonomy. The count of what waits shows on the row.
export function AutonomyRow({ serverId = null }) {
  const t = useT();
  const navigation = useNavigation();
  const n = usePendingApprovals(serverId);
  return <Row icon="activity" label={t('autonomy.title', 'Autonomy')}
    value={n ? t('approvals.waitingN', '{{n}} waiting', { n }) : serverId ? t('autonomy.serverRow', 'Goals in its rooms, and what waits for your OK') : t('autonomy.rowHint', 'All goals, missions and watches — what runs and what it used')}
    onPress={() => navigation.navigate('SettingsAutonomy', serverId ? { serverId } : undefined)} />;
}
