/**
 * A server's ROLES AND PERMISSIONS (round 35 S11): @everyone's permissions,
 * the roles (create, rename, colour, permissions, delete), and who has each.
 * Giving a role to someone is on their member sheet. Nobody grants more than
 * they have themselves — the host keeps bits you lack as they were.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, TextInput, ScrollView, ActivityIndicator } from 'react-native';
import { useSelector } from 'react-redux';
import { useFocusEffect } from '@react-navigation/native';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../i18n/useT';
import { useTheme } from '../../theme';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, Toggle } from '../../components/settings/SettingsPrimitives';
import { PillButton } from '../../components/chrome/BarKit';
import BottomSheet from '../../components/ui/BottomSheet';
import ConfirmDialogService from '../../components/ui/ConfirmDialogService';
import { permGroups } from '../../constants/serverPermissions';
import { can, members, useServerMembers, useServerRoles, createRole, updateRole, deleteRole, setEveryone } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';

const COLORS = ['#7C6CF2', '#2EA88A', '#E0874B', '#D0567A', '#4A90D9', '#B59A2E', '#8A8F98'];
const fail = (e) => notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) });

export default function ServerRolesScreen({ route }) {
  const t = useT();
  const theme = useTheme();
  const c = theme.colors;
  const serverId = route?.params?.serverId || null;
  const server = useSelector(st => (st.contacts?.servers || []).find(x => x.id === serverId)) || null;
  const roles = useServerRoles(serverId);
  const list = useServerMembers(serverId);
  const [edit, setEdit] = useState(null);   // { role? , everyone? } | null
  useFocusEffect(useCallback(() => { if (server) members(server).catch(() => {}); }, [server]));
  if (!server) return <SettingsPage title={t('servers.roles.title', 'Roles and permissions')} icon="shield"><Footnote>{t('servers.gone', 'This server is not here any more.')}</Footnote></SettingsPage>;
  const manage = can(server, 'MANAGE_ROLES');
  const holders = (id) => list.filter(m => (m.roles || []).includes(id)).length;
  return (
    <SettingsPage
      title={t('servers.roles.title', 'Roles and permissions')}
      subtitle={server.name}
      icon="shield"
      right={manage ? <PillButton theme={theme} icon="plus" label={t('servers.roles.new', 'New role')} onPress={() => setEdit({ role: null })} /> : null}
    >
      <SectionHeader title={t('servers.roles.base', 'Everyone')} hint={t('servers.roles.baseHint', 'What every member may do — roles add to it')} />
      <Card>
        <Row icon="users" label="@everyone" value={t('servers.roles.permCount', '{{n}} permission(s)', { n: (server.everyone || []).length || '—' })}
          onPress={can(server, 'MANAGE_SERVER') ? () => setEdit({ everyone: true }) : undefined} />
      </Card>
      <SectionHeader title={t('servers.roles.roles', 'Roles')} />
      <Card>
        {!roles.length && <Row icon="shield" label={t('servers.roles.none', 'No roles yet')} value={manage ? t('servers.roles.noneHint', 'Tap + to make one, then give it to people from their member sheet') : null} />}
        {roles.map(r => (
          <Row key={r.id} icon="shield" iconColor={r.color || c.textSecondary} label={r.name}
            value={t('servers.roles.roleRow', '{{perms}} permission(s) · {{n}} member(s)', { perms: (r.perms || []).length, n: holders(r.id) })}
            onPress={manage ? () => setEdit({ role: r }) : undefined} />
        ))}
      </Card>
      <Footnote>{t('servers.roles.note', 'The owner may do everything. Nobody gives more than they have. Room-by-room changes are in each room\'s settings.')}</Footnote>
      {!!edit && <RoleEditor server={server} edit={edit} onClose={() => setEdit(null)} c={c} t={t} />}
    </SettingsPage>
  );
}

function RoleEditor({ server, edit, onClose, c, t }) {
  const everyone = !!edit.everyone;
  const role = edit.role || null;
  const [name, setName] = useState(role?.name || '');
  const [color, setColor] = useState(role?.color || COLORS[0]);
  const [perms, setPerms] = useState(() => new Set(everyone ? server.everyone || [] : role?.perms || []));
  const [busy, setBusy] = useState(false);
  const [grow, setGrow] = useState(0);
  useEffect(() => { setPerms(new Set(everyone ? server.everyone || [] : role?.perms || [])); }, [role?.id, everyone]);   // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => permGroups(t), [t]);
  const toggle = (p) => setPerms(cur => { const n = new Set(cur); if (n.has(p)) n.delete(p); else n.add(p); return n; });
  const save = async () => {
    setBusy(true);
    try {
      if (everyone) await setEveryone(server, [...perms]);
      else if (role) await updateRole(server, role.id, { name: name.trim() || role.name, color, perms: [...perms] });
      else await createRole(server, { name: name.trim() || t('servers.roles.defaultName', 'New role'), color, perms: [...perms] });
      notify({ kind: 'ok', icon: 'check', text: t('servers.info.saved', 'Saved') });
      onClose();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const remove = () => ConfirmDialogService.show({
    title: t('servers.roles.deleteTitle', 'Delete {{name}}?', { name: role.name }),
    message: t('servers.roles.deleteBody', 'Everyone who has it loses what it gave them.'),
    confirmLabel: t('common.delete', 'Delete'), destructive: true,
    onConfirm: async () => { try { await deleteRole(server, role.id); onClose(); } catch (e) { fail(e); } },
  });
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.8} eager expandRequest={grow}>
      <View style={st.head}>
        <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: c.textPrimary }} numberOfLines={1}>
          {everyone ? '@everyone' : role ? t('servers.roles.edit', 'Edit role') : t('servers.roles.new', 'New role')}
        </Text>
        <Pressable onPress={save} disabled={busy} style={[st.save, { backgroundColor: c.accent }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={c.bgBase} /> : <Text style={{ color: c.bgBase, fontWeight: '800' }}>{t('common.save', 'Save')}</Text>}
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={st.pad} keyboardShouldPersistTaps="handled">
        {!everyone && (<>
          <TextInput value={name} onChangeText={setName} onFocus={() => setGrow(g => g + 1)} placeholder={t('servers.roles.namePlaceholder', 'Role name, e.g. Editors')} placeholderTextColor={c.textGhost}
            maxLength={40} style={[st.input, { color: c.textPrimary, borderColor: c.border }]} />
          <View style={st.colors}>
            {COLORS.map(x => (
              <Pressable key={x} onPress={() => setColor(x)} style={[st.dot, { backgroundColor: x, borderColor: color === x ? c.textPrimary : 'transparent' }]} accessibilityRole="radio" accessibilityState={{ selected: color === x }} />
            ))}
          </View>
        </>)}
        {groups.map(g => (
          <View key={g.id} style={{ gap: 2 }}>
            <Text style={[st.group, { color: c.textSecondary }]}>{g.title}</Text>
            {g.perms.map(([p, label]) => (
              <Pressable key={p} onPress={() => toggle(p)} style={st.perm} accessibilityRole="switch" accessibilityState={{ checked: perms.has(p) }}>
                <Text style={{ flex: 1, fontSize: 14.5, color: c.textPrimary }}>{label}</Text>
                <Toggle value={perms.has(p)} onValueChange={() => toggle(p)} accessibilityLabel={label} />
              </Pressable>
            ))}
          </View>
        ))}
        {!!role && (
          <Pressable onPress={remove} style={[st.danger, { borderColor: c.danger }]} accessibilityRole="button">
            <Feather name="trash-2" size={15} color={c.danger} />
            <Text style={{ color: c.danger, fontWeight: '700' }}>{t('servers.roles.delete', 'Delete this role')}</Text>
          </Pressable>
        )}
      </ScrollView>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingBottom: 8 },
  save: { height: 36, paddingHorizontal: 16, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pad: { paddingHorizontal: 20, paddingBottom: 40, gap: 14 },
  input: { height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  colors: { flexDirection: 'row', gap: 10 },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2 },
  group: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 6, marginBottom: 2 },
  perm: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  danger: { flexDirection: 'row', gap: 8, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
});
