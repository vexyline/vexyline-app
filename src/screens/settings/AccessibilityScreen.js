/**
 * ACCESSIBILITY (round 44 S1) — what you are shown, and (round 80) WHO CAN REACH YOU.
 *
 *   who can reach me       per linked host (Vexyline Cloud first): who may invite you to a room —
 *                          which is also how someone writes to you first — and who may call you:
 *                          everyone, my contacts, nobody. Kept on the host, enforced there.
 *   yours                  Show mature content — up to which level servers,
 *                          their public assistants and apps appear in search
 *   a server's (serverId)  who the server is for — its level; those who allow
 *                          less do not find it (MANAGE_SERVER to change)
 */
import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { reachOf, onReach, loadReach, setReach } from '../../services/server/peopleSync';
import { useDispatch, useSelector } from 'react-redux';
import SettingsPage from '../../components/settings/SettingsPage';
import { SectionHeader, Card, Row, Footnote, Toggle, ChoiceLine } from '../../components/settings/SettingsPrimitives';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { LEVELS, allowLabel, levelLabel } from '../../features/servers/maturity';
import { setMaturity } from '../../store/slices/privacySlice';
import { updateServer } from '../../store/slices/contactsSlice';
import { can, updateServerInfo, setServerPrivate } from '../../services/server/serverSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';

export default function AccessibilityScreen({ route }) {
  const t = useT();
  const c = useTheme().colors;
  const dispatch = useDispatch();
  const serverId = route?.params?.serverId || null;
  const server = useSelector(st => (serverId ? (st.contacts?.servers || []).find(x => x.id === serverId) : null));
  const mine = useSelector(st => st.privacy?.maturity || 0);
  const check = (on) => (on ? <Feather name="check" size={18} color={c.accent} /> : null);

  if (serverId) {
    const may = !!server && can(server, 'MANAGE_SERVER');
    const level = server?.maturity || 0;
    // At once (round 45 S3): shown chosen now, sent behind; put back if the host says no.
    const pick = (l) => {
      const was = level;
      dispatch(updateServer({ id: server.id, maturity: l }));
      updateServerInfo(server, { maturity: l }).catch((e) => {
        dispatch(updateServer({ id: server.id, maturity: was }));
        notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message });
      });
    };
    // Private (round 48): not in search but by its exact #handle; people ask to join.
    const priv = !server?.open;
    const setPriv = (v) => {
      dispatch(updateServer({ id: server.id, open: !v }));
      setServerPrivate(server, v).catch((e) => {
        dispatch(updateServer({ id: server.id, open: v }));
        notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || e?.message });
      });
    };
    return (
      <SettingsPage title={t('settings.nav.accessibility', 'Accessibility')} subtitle={server?.name || ''} icon="eye">
        <SectionHeader title={t('servers.privacy', 'Who can find it')} />
        <Card>
          <Row icon="lock" label={t('servers.privateRow', 'Private server')}
            right={<Toggle value={priv} disabled={!may} onValueChange={setPriv} accessibilityLabel={t('servers.privateRow', 'Private server')} />} />
        </Card>
        <Footnote>{priv
          ? t('servers.privateNote', 'Not listed in search. Someone who types its exact #handle sees only its name and picture and can ask to join — requests wait in Members and invites.')
          : server?.handle
            ? t('servers.openNote', 'Listed in search on this host (#{{handle}}); anyone may join.', { handle: server.handle })
            : t('servers.openNoHandle', 'Give it a #handle (server settings) to be found in search.')}</Footnote>
        <SectionHeader title={t('maturity.serverRow', 'Mature content')} hint={t('maturity.serverHint', 'Who this server is for')} />
        <Card>
          {LEVELS.map(l => <Row key={l} icon={l ? 'eye-off' : 'users'} label={levelLabel(l)} onPress={may ? () => pick(l) : undefined} right={check(level === l)} />)}
        </Card>
        <Footnote>{may
          ? t('maturity.serverNote', 'Its info and its assistants show the level. People who allow less do not find it, its public assistants or its apps in search.')
          : t('maturity.serverNoRight', 'Set by those who manage the server.')}</Footnote>
      </SettingsPage>
    );
  }
  // One page each (round 82): Who can reach me, and Filters. Without a page (an old link): both.
  const page = route?.params?.page || null;
  const filters = (
    <>
      <SectionHeader title={t('filters.audience', 'Who it is for')} hint={t('filters.audienceHint', 'Servers, public assistants and apps in search')} />
      <Card>
        {LEVELS.map(l => <Row key={l} icon={l ? 'eye-off' : 'shield'} label={allowLabel(l)} onPress={() => dispatch(setMaturity(l))} right={check(mine === l)} />)}
      </Card>
      <Footnote>{t('filters.note', 'Search leaves out servers, their public assistants and published apps made for an audience beyond this. Servers you are in stay yours.')}</Footnote>
    </>
  );
  if (page === 'filters') {
    return <SettingsPage title={t('filters.title', 'Filters')} subtitle={t('filters.sub', 'What search shows you')} icon="filter">{filters}</SettingsPage>;
  }
  if (page === 'reach') {
    return (
      <SettingsPage title={t('reach.title', 'Who can reach me')} subtitle={t('reach.sub', 'Messages, invitations and calls, on every device')} icon="user-check">
        <ReachSections t={t} />
      </SettingsPage>
    );
  }
  return (
    <SettingsPage title={t('settings.nav.accessibility', 'Accessibility')} subtitle={t('settings.nav.accessibilitySub3', 'Who can reach you, and filters')} icon="eye">
      <ReachSections t={t} />
      {filters}
    </SettingsPage>
  );
}

const RULES = ['everyone', 'contacts', 'nobody'];
const EMPTY = [];
const ruleLabel = (t, r) => (r === 'contacts' ? t('reach.contacts', 'My contacts') : r === 'nobody' ? t('reach.nobody', 'Nobody') : t('reach.everyone', 'Everyone'));

/** Who can reach me, for each linked host (Vexyline Cloud first). */
function ReachSections({ t }) {
  const list = useSelector(st => st.instances?.list || EMPTY);
  const hosts = useMemo(() => [...list].sort((a, b) => (b.mode === 'hosted') - (a.mode === 'hosted')), [list]);
  useSyncExternalStore(onReach, () => hosts.map(h => JSON.stringify(reachOf(h.id))).join('|'));
  useEffect(() => { hosts.forEach(h => { if (!reachOf(h.id)) loadReach(h.id).catch(() => {}); }); }, [hosts.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [picked, setPicked] = useState({});
  if (!hosts.length) return <Footnote>{t('reach.noHost', 'Anyone who has your room code can write to you here. Sign in to Vexyline Cloud (or link a host) to choose who can reach you.')}</Footnote>;
  // Shown at once; the host is told after (round 84). Round 96 ("the pills are not responding"): the
  // choice is held on this screen too, so it shows the moment it is tapped whatever the host does; a
  // refusal puts it back and says why.
  const pick = (h, key, rule) => {
    setPicked(p => ({ ...p, [`${h.id}:${key}`]: rule }));
    setReach(h.id, { [key]: rule })
      .then(() => setPicked(p => { const n = { ...p }; delete n[`${h.id}:${key}`]; return n; }))
      .catch(e => {
        setPicked(p => { const n = { ...p }; delete n[`${h.id}:${key}`]; return n; });
        notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || t('reach.failed', 'Could not change it — is the host reachable?') });
      });
  };
  return (
    <>
      {hosts.map((h) => {
        const r = reachOf(h.id);
        const name = h.mode === 'hosted' ? t('cloud.name', 'Vexyline Cloud') : (h.name || h.url);
        const now = (key) => picked[`${h.id}:${key}`] || r?.[key] || 'everyone';
        return (
          <React.Fragment key={h.id}>
            <SectionHeader title={t('reach.title', 'Who can reach me')} hint={hosts.length > 1 ? name : undefined} />
            <Card>
              {r ? [['rooms', 'message-circle', t('reach.rooms', 'Write to me and invite me to rooms')], ['calls', 'phone', t('reach.calls', 'Call me')]].map(([key, icon, label], i) => (
                <ChoiceLine key={key} first={i === 0} icon={icon} label={label} options={RULES} value={now(key)}
                  onChange={(rule) => { if (rule !== now(key)) pick(h, key, rule); }} format={(v) => ruleLabel(t, v)} />
              )) : <Row icon="message-circle" label={t('reach.rooms', 'Write to me and invite me to rooms')} value={t('reach.loading', 'Checking…')} />}
            </Card>
            <Footnote>{t('reach.note', 'Someone you do not allow cannot start a conversation with you, invite you to a room or ring you; they are not told why. People you blocked never can. It applies on every device.')}</Footnote>
          </React.Fragment>
        );
      })}
    </>
  );
}
