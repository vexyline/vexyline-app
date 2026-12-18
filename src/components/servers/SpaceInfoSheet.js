/**
 * A SPACE of a server (round 38 U1/U4) — its header in Rooms opens this:
 * what it is for, its rooms, its default assistants; ⋮ → its actions in the
 * same sheet (Edit space, New room here). Drawn with the entity sheet kit,
 * like a person's and an assistant's sheets.
 */
import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { useSelector } from 'react-redux';
import BottomSheet from '../ui/BottomSheet';
import { SheetHead, ProfileHero, HeroAvatar, HeroButton, InfoCard, Line, ActionRow, sheetStyles } from '../sheets/EntitySheetKit';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { can } from '../../services/server/serverSync';
import { tagOf } from '../../features/people/mentions';
import { askDeleteSpace } from '../../features/servers/serverActions';

export default function SpaceInfoSheet({ server, spaceId, onClose, start = 'main', onEdit, onNewRoom }) {
  const theme = useTheme();
  const c = theme.colors;
  const t = useT();
  const [view, setView] = useState(start);
  const space = (server?.spaces || []).find(x => x.id === spaceId) || null;
  const roomCount = useSelector(st => (st.rooms?.rooms || []).filter(r => r.serverId === server?.id && r.spaceId === spaceId).length);
  if (!server || !space) return null;
  const manage = can(server, 'MANAGE_ROOMS');
  const defaults = (space.defaultAssistants || []).map(id => (server.assistants || []).find(a => a.id === id)?.name).filter(Boolean);
  const go = (fn) => { onClose(); setTimeout(fn, 250); };
  return (
    <BottomSheet visible onClose={onClose} snapTo={0.55} eager
      header={view === 'main' ? (
        <ProfileHero c={c} t={t} color={server.avatarColor || c.accent} name={space.name} kind={`#${tagOf(space.name)} · ${server.name}`}
          description={space.description || null}
          onMore={manage ? () => setView('actions') : null} onClose={onClose}
          avatar={<HeroAvatar c={c} color={server.avatarColor || c.accent} icon="hash" />}
          buttons={manage && onNewRoom ? <HeroButton c={c} color={server.avatarColor || c.accent} primary icon="plus" label={t('servers.spaceSheet.newRoomShort', 'New room')} onPress={() => go(onNewRoom)} /> : null} />
      ) : <SheetHead c={c} t={t} title={`#${tagOf(space.name)}`} onBack={start !== 'actions' ? () => setView('main') : null} />}>
      {view === 'main' ? (
        <View style={{ paddingBottom: 28 }}>
          <View style={[sheetStyles.pad, { paddingBottom: 0 }]}>
          <InfoCard c={c}>
            <Line c={c} icon="message-square">{t('servers.spaceSheet.rooms', '{{n}} room(s)', { n: roomCount })}</Line>
            <Line c={c} icon="zap">{defaults.length ? t('servers.spaceSheet.defaults', 'New rooms start with {{names}}', { names: defaults.join(', ') }) : t('servers.spaceSheet.noDefaults', 'No default assistants')}</Line>
          </InfoCard>
          <Text style={[sheetStyles.note, { color: c.textGhost }]}>{t('servers.spaceSheet.how', 'Mention it in a message as #{{tag}} — a tap opens it.', { tag: tagOf(space.name) })}</Text>
          </View>
        </View>
      ) : (
        <View style={sheetStyles.pad}>
          <ActionRow c={c} icon="edit-2" label={t('rooms.space.edit', 'Edit space')} hint={t('servers.spaceSheet.editHint', 'Name, description, default assistants')} onPress={() => go(onEdit)} />
          <ActionRow c={c} icon="plus" label={t('rooms.space.newRoom', 'New room here')} onPress={() => go(onNewRoom)} />
          <ActionRow c={c} icon="trash-2" danger label={t('servers.spaces.delete', 'Delete this space')} onPress={() => go(() => askDeleteSpace({ server, space, t }))} />
        </View>
      )}
    </BottomSheet>
  );
}
