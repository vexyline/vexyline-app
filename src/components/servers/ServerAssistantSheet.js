/**
 * A SERVER'S ASSISTANT, as members see it (round 38 U2 / A2) — from the Rooms
 * header (an assistant picked in the bar), a message's avatar, a mention.
 *
 * What a member sees: who it belongs to, where it answers (its owner's phone,
 * or the host — then it answers while phones sleep), what of the server's
 * Library it may read, how to ask it (@Name). Its usage is only what it did IN
 * THIS SERVER (never its owner's private conversations), shown to its owner and
 * to people who manage assistants. Its model and key are its owner's (or the
 * server's keys) — members do not bring their own for it.
 */
import { levelLabel } from '../../features/servers/maturity';
import { kindLabelOf } from '../../features/assistants/kinds';
import { Toggle } from '../settings/SettingsPrimitives';
import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { setOwnProviderFor } from '../../store/slices/uiSlice';
import { ownKey } from '../../features/servers/ownProvider';
import { useNavigation } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import BottomSheet from '../ui/BottomSheet';
import { SheetHead, ProfileHero, HeroAvatar, HeroIconButton, Badge, InfoCard, ActionRow, Stats, Stat, Section, Fact, sheetStyles, SheetScroll } from '../sheets/EntitySheetKit';
import ConfirmDialogService from '../ui/ConfirmDialogService';
import { addContact, removeContact } from '../../store/slices/contactsSlice';
import { contactFromServerAssistant } from '../../features/servers/publicAssistants';
import { blueprintOf } from '../../features/assistants/blueprint';
import { openAssistantSettings } from '../../features/servers/openAssistantSettings';
import { useBlobUri } from '../../services/server/useBlobUri';
import { StyleSheet } from 'react-native';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { can, useServerMembers } from '../../services/server/serverSync';
import { connectionOf } from '../../services/server/instances';
import { notify } from '../../ui/notifyStore';
import { assistantHandle } from '../../features/people/mentions';

export default function ServerAssistantSheet({ server, assistant: a, onClose, start = 'main', onNewRoom = null, onMention = null }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const navigation = useNavigation();
  const [view, setView] = useState(start);
  const me = useSelector(st => (st.instances?.list || []).find(x => x.id === server?.instanceId)?.accountId) || null;
  const members = useServerMembers(server?.id || null);
  const mine = useSelector(st => (st.contacts?.contacts || []).find(x => x.id === a?.id)) || null;
  const mayManage = !!a && (a.ownerId === me || can(server, 'MANAGE_ASSISTANTS'));
  const [usage, setUsage] = useState(null);
  const roomsWith = useSelector(st => (st.rooms?.rooms || []).filter(r => r.serverId === server?.id && ((r.assistantIds || []).includes(a?.id) || r.assistantId === a?.id)).length);
  const dispatch = useDispatch();
  const useOwn = useSelector(st => !!st.ui?.ownProviderFor?.[ownKey(server?.id, a?.id)]);
  useEffect(() => {
    if (!mayManage || !server) return undefined;
    let live = true;
    connectionOf(server.instanceId)?.request('assistant.serverUsage', { server: server.id, assistant: a.id, days: 30 })
      .then(r => { if (live) setUsage(r?.usage || null); }).catch(() => {});
    return () => { live = false; };
  }, [mayManage, server, a?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const bannerHost = useBlobUri(server?.instanceId, a?.banner || null);
  if (!a || !server) return null;
  const owner = a.ownerId === me ? t('servers.people.yourAssistant', 'Yours') : (members.find(m => m.id === a.ownerId)?.displayName || t('servers.people.someones', 'A member\'s'));
  const handle = `@${assistantHandle(a) || a.name}`;
  // Its profile (round 41 E1): yours from its blueprint; someone else's as its owner shared it.
  let bp = null;
  if (mine && !mine.serverRef) { try { bp = blueprintOf(mine); } catch { bp = null; } }
  const goals = (bp?.goals?.length ? bp.goals : a.profile?.goals) || [];
  const tracks = bp?.tracks?.length ? bp.tracks.map(x => x.label) : (a.profile?.tracks || []);
  const caps = mine && !mine.serverRef ? { web: mine.webSearch !== false, documents: mine.documents !== false } : (a.profile?.caps || null);
  // In my contacts (round 41 E2): added from here, removed from here (after a confirm).
  const inContacts = !!mine;
  // Round 98: yours = you made it (its owner on this host), not merely an assistant in your contacts.
  // Round 132: and editable here — the built-in Vexy (or an installed one) with the same id is not "yours to edit".
  const isOwn = !!mine && !mine.serverRef && !mine.isBuiltIn && mine.source !== 'installed' && (!a.ownerId || !me || a.ownerId === me);
  const toggleContact = () => {
    if (isOwn) return;
    if (!inContacts) {
      dispatch(addContact(contactFromServerAssistant(server, a)));
      notify({ kind: 'ok', icon: 'user-plus', text: t('servers.assistantSheet.added', '{{name}} is in your contacts', { name: a.name }) });
      return;
    }
    ConfirmDialogService.show({
      title: t('servers.assistantSheet.removeContactTitle', 'Remove {{name}} from your contacts?', { name: a.name }),
      message: t('servers.assistantSheet.removeContactBody', 'It stays in its server; you can add it again from its profile.'),
      confirmLabel: t('common.remove', 'Remove'), destructive: true,
      onConfirm: () => dispatch(removeContact(a.id)),
    });
  };
  const isDefault = (server.defaultAssistants || []).includes(a.id);
  const copy = () => { Clipboard.setStringAsync(handle).catch(() => {}); notify({ kind: 'ok', icon: 'copy', text: t('people.handleCopied', '@{{handle}} copied', { handle: handle.slice(1) }) }); };
  const go = (fn) => { onClose(); setTimeout(fn, 250); };
  const fmtN = (n) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n ?? 0));
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.66} eager
      // Drawn like the Rooms assistant profile (round 40 H4); its top drags the sheet.
      header={view === 'main' ? (
        <ProfileHero c={c} t={t} color={a.color || c.llm} name={a.name} bannerUri={(isOwn && mine?.bannerUri) || bannerHost}
          kind={`${isOwn && mine ? kindLabelOf(mine) : kindLabelOf(a)} · ${handle}`} onKind={copy}
          description={a.description || null}
          onMore={() => setView('actions')} onClose={onClose}
          avatar={<HeroAvatar c={c} color={a.color || c.llm} icon={mine?.avatarUri || a.avatarUri ? null : (a.icon || 'zap')} uri={mine?.avatarUri || a.avatarUri || null} />}
          // Icon buttons, as on every profile (round 41 E2/E3): notes (yours), contact, message.
          buttons={<>
            {isOwn && <HeroIconButton c={c} icon="bookmark" label={t('profile.notes', 'Notes')} onPress={() => go(() => navigation.navigate({ name: 'NotesAbout', params: { assistantId: a.id }, pop: true }))} />}
            {!isOwn && <HeroIconButton c={c} icon={inContacts ? 'user-check' : 'user-plus'} active={inContacts} color={a.color || c.llm}
              label={inContacts ? t('servers.assistantSheet.inContacts', 'In your contacts') : t('servers.assistantSheet.addContact', 'Add to contacts')} onPress={toggleContact} />}
            {!!onMention && <HeroIconButton c={c} color={a.color || c.llm} filled icon="message-circle" label={t('profile.message', 'Message')} onPress={() => go(() => onMention(a))} />}
          </>} />
      ) : <SheetHead c={c} t={t} title={a.name} onBack={start !== 'actions' ? () => setView('main') : null} />}>
      {view === 'main' ? (
        <SheetScroll style={[sheetStyles.pad, { gap: 14 }]}>
          <Stats>
            <Stat c={c} value={String(roomsWith)} label={t('profile.rooms', 'Rooms')} />
            {!!usage && <Stat c={c} value={fmtN(usage.replies || 0)} label={t('profile.replies', 'Replies')} />}
            {!!usage && <Stat c={c} value={fmtN(usage.tokens || 0)} label={t('profile.tokens', 'Tokens')} />}
            <Stat c={c} value={Array.isArray(a.folders) ? String(a.folders.length) : '∞'} label={t('servers.assistantSheet.folders', 'Folders')} />
          </Stats>
          {!!usage && <Text style={[sheetStyles.note, { color: c.textGhost, textAlign: 'center' }]}>{t('servers.assistantSheet.usageNote', 'In this server, the last 30 days')}</Text>}

          <Section c={c} title={t('profile.answersWith', 'Answers with')}>
            <Fact c={c} icon={a.answersOn === 'host' ? 'server' : 'smartphone'} strong>{a.served
              ? t('servers.assistantSheet.served', 'The server\'s providers — on the host, even while phones sleep')
              : a.answersOn === 'host'
                ? t('servers.assistantSheet.onHost', 'Answers on the host — even while phones sleep')
                : t('servers.assistantSheet.onPhone', 'Answers from its owner\'s phone, when it is online')}</Fact>
            <View style={st.badges}>
              {caps?.web && <Badge c={c} icon="globe" text={t('assistant.cap.web', 'Web')} />}
              {caps?.documents && <Badge c={c} icon="file-text" text={t('assistant.cap.docs', 'Documents')} />}
              {!!tracks.length && <Badge c={c} icon="bookmark" text={t('profile.keepsNotes', 'Keeps notes')} />}
              {isDefault && <Badge c={c} icon="star" text={t('servers.assistants.default', 'default')} />}
              {!!a.public && <Badge c={c} icon="globe" text={t('serverAi.public', 'Public')} />}
              {!!a.ownProvider && <Badge c={c} icon="user" text={t('servers.assistantSheet.byo', 'your provider allowed')} />}
              {/* From a server with mature content (round 43 M2): the same neutral mark. */}
              {server.maturity > 0 && <Badge c={c} icon="eye-off" text={levelLabel(server.maturity)} />}
            </View>
          </Section>

          {!!tracks.length && (
            <Section c={c} title={t('profile.remembers', 'Remembers about you')}>
              <View style={st.badges}>{tracks.map(x => <Badge key={x} c={c} text={x} />)}</View>
            </Section>
          )}

          {!!goals.length && (
            <Section c={c} title={t('assistant.goals', 'Helps with')}>
              {goals.slice(0, 6).map(g => <Text key={g} style={{ fontSize: 13.5, color: c.textSecondary }}>{`• ${g}`}</Text>)}
            </Section>
          )}

          <Section c={c} title={t('servers.assistantSheet.whose', 'Belongs to')}>
            <Fact c={c} icon="user" strong>{owner}</Fact>
          </Section>

          <Section c={c} title={t('servers.assistantSheet.reads', 'Reads in the Library')}>
            <Fact c={c} icon="book">{Array.isArray(a.folders)
              ? t('servers.assistants.someFolders', '{{n}} folder(s) of the Library', { n: a.folders.length })
              : t('servers.assistants.allLibraryLong', 'The server\'s whole Library')}</Fact>
          </Section>

          {/* It lets members use their own provider (round 39): answered on THIS phone, with your model and key. */}
          {!!a.ownProvider && a.ownerId !== me && (
            <InfoCard c={c}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14.5, fontWeight: '700', color: c.textPrimary }}>{t('serverAi.askMine', 'Ask it with my provider')}</Text>
                  <Text style={{ fontSize: 12.5, color: c.textGhost }}>{useOwn ? t('serverAi.askMineOn', 'Your @mentions are answered on this phone, with your model') : t('serverAi.askMineOff', 'Off: the server answers')}</Text>
                </View>
                <Toggle value={useOwn} onValueChange={(on) => dispatch(setOwnProviderFor({ key: ownKey(server.id, a.id), on }))} />
              </View>
            </InfoCard>
          )}
          <Text style={[sheetStyles.note, { color: c.textGhost }]}>
            {t('servers.assistantSheet.how', 'Ask it in any room of {{server}}: write {{handle}} and your question. Its model and key are set by its owner (or the server\'s keys) — members don\'t need their own.', { server: server.name, handle })}
          </Text>
        </SheetScroll>
      ) : (
        <View style={sheetStyles.pad}>
          {!!onMention && <ActionRow c={c} icon="at-sign" label={t('servers.assistantSheet.mention', 'Mention it here')} onPress={() => go(() => onMention(a))} />}
          {!!onNewRoom && <ActionRow c={c} icon="message-square" label={t('rooms.sa.newRoom', 'New room with {{name}}', { name: a.name })} onPress={() => go(() => onNewRoom(a))} />}
          <ActionRow c={c} icon="copy" label={t('servers.assistantSheet.copy', 'Copy {{handle}}', { handle })} onPress={() => { copy(); onClose(); }} />
          {mayManage && <ActionRow c={c} icon="settings" label={t('rooms.sa.settings', 'Assistant settings')} hint={t('servers.assistantSheet.settingsHint2', 'Its editor here: folders, how it answers, permissions')}
            // At once (round 43 S8): the editor opens UNDER the sheet as it slides away.
            onPress={() => { openAssistantSettings(navigation, { server, assistantId: a.id, mine: isOwn }); onClose(); }} />}
        </View>
      )}
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
});
