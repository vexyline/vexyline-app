import React, { memo, useRef } from 'react';
import { kindLabelOf } from '../../features/assistants/kinds';
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import useScreenInsets from '../../navigation/useScreenInsets';
import Feather from '@expo/vector-icons/Feather';
import BottomSheet from '../ui/BottomSheet';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { canReport } from '../../services/moderation/report';

const HANDLE_H = 22;
const HEADER_H = 58;
const ROW_H = 58;

/** The actions for an entity — shared by this sheet and the profile's ⋯ (round 41 E4). */
export function entityActions(e, t, c) {
  const remote = e?.type === 'server' && !!e.instanceId;
  // Round 93: a server, or a server's public assistant, on Vexyline Cloud can be reported to its staff.
  const reportServer = remote && canReport({ instanceId: e.instanceId });
  const reportAssistant = e?.type === 'assistant' && !!e.serverRef?.instanceId && canReport({ instanceId: e.serverRef.instanceId });
  return remote ? [
    { id: 'server_manage', icon: 'users', label: t('rooms.serverManage', 'Members and invites'), color: c.textSecondary },
    ...(reportServer ? [{ id: 'server_report', icon: 'flag', label: t('report.title.server', 'Report this server'), color: c.danger }] : []),
  ] : [
    { id: 'new_with_entity', icon: 'message-square', label: t('rooms.newConversation', 'New room'), color: c.accent },
    { id: 'entity_info', icon: 'user', label: t('rooms.entityInfo', 'Profile'), color: c.textSecondary },
    ...(e?.type === 'assistant' ? [
      { id: 'open_notes', icon: 'bookmark', label: t('rooms.notes', 'Notes about you'), color: c.textSecondary },
      ...(e.serverRef ? [] : [
        { id: 'edit_assistant', icon: 'settings', label: t('rooms.assistantSettings', 'Settings'), color: c.textSecondary },
        { id: 'duplicate_assistant', icon: 'copy', label: t('rooms.duplicate', 'Duplicate and customise'), color: c.textSecondary },
      ]),
      ...(reportAssistant ? [{ id: 'assistant_report', icon: 'flag', label: t('report.title.assistant', 'Report this assistant'), color: c.danger }] : []),
      ...(e.isBuiltIn ? [] : [
        { id: 'delete_assistant', icon: 'trash-2', label: e.serverRef ? t('rooms.removeContact', 'Remove from contacts') : t('rooms.deleteAssistant', 'Delete'), color: c.danger },
      ]),
    ] : []),
  ];
}

/** Actions for the selected entity, opened from the header's three dots. */
function EntitySheet({ visible, entity, onAction, onClose, onClosed }) {
  const theme = useTheme();
  const t = useT();
  const insets = useScreenInsets({ tabBar: false });
  const { height: screenH } = useWindowDimensions();

  // Keep the last entity so the content doesn't vanish during the slide-out.
  const last = useRef(entity);
  if (entity) last.current = entity;
  const e = last.current;
  if (!e) return null;

  const c = theme.colors;
  const kind = e.type === 'server' ? t('rooms.server', 'Server')
    : e.type === 'assistant' ? kindLabelOf(e)
    : t('rooms.contact', 'Contact');

  const actions = entityActions(e, t, c);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={onClosed}
      // Sized to its rows plus the system navigation bar: a fixed fraction
      // left the last rows under Android's nav bar on shorter screens.
      snapTo={Math.min(0.9, (HANDLE_H + HEADER_H + actions.length * ROW_H + insets.bottom + 12) / screenH)}
      expandable={false}
      header={
        <View style={st.header}>
          <Text style={[st.name, { color: c.textPrimary }]} numberOfLines={1}>{e.name}</Text>
          <Text style={[st.kind, { color: c.textGhost }]}>{kind}</Text>
        </View>
      }
    >
      {/* The room actions sheet's look: grouped card, neutral icon tiles,
          red only for destructive — one style for every actions sheet. */}
      <View style={[st.group, { backgroundColor: c.bgElevated }]}>
        {actions.map((a, i) => {
          const danger = a.color === c.danger || /delete|remove|leave/.test(a.id);
          return (
            <Pressable
              key={a.id}
              onPress={() => onAction(a.id)}
              style={({ pressed }) => [
                st.row,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                pressed && { backgroundColor: c.bgBase },
              ]}
              accessibilityRole="button"
            >
              <View style={[st.icon, { backgroundColor: danger ? `${c.danger}1F` : c.bgBase }]}>
                <Feather name={a.icon} size={16} color={danger ? c.danger : c.textSecondary} />
              </View>
              <Text style={[st.label, { color: danger ? c.danger : c.textPrimary }]}>{a.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 12 },
  name: { fontSize: 17, fontWeight: '600' },
  kind: { fontSize: 12, marginTop: 2 },
  group: { borderRadius: 14, overflow: 'hidden', marginHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 13 },
  icon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontSize: 15 },
});

export default memo(EntitySheet);
