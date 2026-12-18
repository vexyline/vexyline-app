import FastImage from '../ui/FastImage';
import { kindLabelOf } from '../../features/assistants/kinds';
import React, { useRef, memo, useCallback, useMemo } from 'react';
import { View, Text, TextInput, Pressable, Keyboard, StyleSheet } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { useRoomSelectionCount } from '../../features/rooms/roomSelectionStore';
import { avatarPalette } from '../../features/rooms/avatarPalette';
import Logo from '../brand/Logo';
import { LogoOrCall } from '../chrome/CallMark';
import { useAppLock } from '../security/useAppLock';
import { lockNow } from '../../services/security/appLock';
import { PillButton, TitleChip, barStyles, BAR, LOGO_STYLE, LockButton, SpaceBrand } from '../chrome/BarKit';
import { AutonomyButton } from '../../features/approvals/ApprovalsEntry';

const AVATAR = BAR.avatar;   // the same in every header (BarKit BAR.avatar)

function EntityAvatar({ entity, theme }) {
  const c = theme.colors;
  const isAssistant = entity.type === 'assistant';
  const { bg, glyph, border } = useMemo(() => avatarPalette(entity.avatarColor, theme, isAssistant
    ? { bg: c.bgBase, glyph: c.llm, border: c.llm }
    : { bg: c.bgBase, glyph: c.textSecondary, border: c.border }),
  [entity.avatarColor, isAssistant, theme, c]);

  return (
    // A picture shows as it is — its see-through parts too (round 92): no colour or ring behind it.
    <View style={[st.avatar, { backgroundColor: entity.avatarUri ? 'transparent' : bg }, border && !entity.avatarUri && { borderWidth: 1, borderColor: border }]}>
      {entity.avatarUri ? (
        <FastImage source={{ uri: entity.avatarUri }} style={[StyleSheet.absoluteFill, st.round]} />
      ) : entity.avatarIcon ? (
        <Feather name={entity.avatarIcon} size={13} color={glyph} />
      ) : entity.type === 'server' ? (
        <Text style={st.avatarGlyph}>{entity.icon || '🌐'}</Text>
      ) : isAssistant ? (
        <Feather name="zap" size={12} color={glyph} />
      ) : (
        <Text style={[st.avatarInit, { color: glyph }]}>{(entity.name || '?')[0].toUpperCase()}</Text>
      )}
    </View>
  );
}

/**
 * Four states, highest priority first:
 *
 *   selection   ✕   3 selected                         🗑
 *   search      ‹   [ 🔍 Search conversations      ✕ ]
 *   entity      ‹   [ (●) Vexy / Assistant ]        🔍  ⋮
 *   default         Conversations                     🔍
 *
 * Selection comes from the store, not the `mode` prop, so only this header
 * and the cards re-render when it changes. Dragging anywhere on the header
 * moves the entity bar; taps on the buttons still go through.
 *
 * No enter animation. The state swap is a hard cut on purpose: the field is
 * autoFocus, and a TextInput that mounts mid-fade can't take focus until the
 * animation settles, so the first character or two were being dropped. Every
 * state is also exactly HEADER_H tall, so entering and leaving search never
 * reflows the stage below.
 */
function RoomsHeader({
  mode, entity: entityProp, searchQuery, onSearchChange,
  onOpenSearch, onCloseSearch, onExitSelection, onDeleteSelection,
  onClearEntity: onClearEntityProp, onEntityActions: onEntityActionsProp, onEntityInfo: onEntityInfoProp, gesture,
  entitySelection = null,   // { count, onExit, onMore } — the entity bar's selection mode
  // Inside a server, a SPACE or an ASSISTANT picked in the bar (round 36 S3/S9):
  // its own header, like an assistant picked on the main screen — ‹ back to the
  // whole server, its name, ⋮ its actions.
  sub = null, onClearSub, onSubActions, onSubInfo = null,
}) {
  const inSub = !!sub && entityProp?.type === 'server';
  const entity = inSub ? sub : entityProp;
  const onClearEntity = inSub ? onClearSub : onClearEntityProp;
  const onEntityActions = inSub ? onSubActions : onEntityActionsProp;
  const onEntityInfo = inSub ? (onSubInfo || onSubActions) : onEntityInfoProp;
  const lockOn = useAppLock().enabled;   // lock button only when a PIN is set
  const theme = useTheme();
  const t = useT();
  const c = theme.colors;
  const b = barStyles(theme);
  const count = useRoomSelectionCount();
  const inputRef = useRef(null);

  const view = count > 0 ? 'selection'
    : mode === 'entity' && !entity ? 'default'
    : mode;

  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    onCloseSearch();
  }, [onCloseSearch]);

  const clearQuery = useCallback(() => onSearchChange(''), [onSearchChange]);

  let content;
  if (entitySelection) {
    // Selecting entities (long-press in the entity bar): ✓ finishes, ⋮ acts.
    content = (
      <>
        <PillButton theme={theme} icon="x" label={t('common.cancel', 'Cancel')} onPress={entitySelection.onExit} />
        <Text style={b.count} numberOfLines={1}>
          {t('rooms.selectedCount', '{{count}} selected', { count: entitySelection.count })}
        </Text>
        <View style={b.actions}>
          <PillButton theme={theme} icon="check" tint={c.accent} label={t('rooms.reorderDone', 'Done')} onPress={entitySelection.onExit} />
          <PillButton theme={theme} icon="more-vertical" label={t('common.more', 'More')} onPress={entitySelection.onMore} disabled={!entitySelection.count} />
        </View>
      </>
    );
  } else if (view === 'selection') {
    content = (
      <>
        <PillButton theme={theme} icon="x" label={t('common.cancel', 'Cancel')} onPress={onExitSelection} />
        <Text style={b.count} numberOfLines={1}>
          {t('rooms.selectedCount', '{{count}} selected', { count })}
        </Text>
        <View style={b.actions}>
          <PillButton
            theme={theme}
            icon="trash-2"
            tint={c.danger || c.warning}
            label={t('common.delete', 'Delete')}
            onPress={onDeleteSelection}
            disabled={!count}
          />
        </View>
      </>
    );
  } else if (view === 'search') {
    content = (
      <>
        <PillButton theme={theme} icon="chevron-left" label={t('common.back', 'Back')} onPress={closeSearch} />
        <View style={b.field}>
          <Feather name="search" size={15} color={c.textGhost} />
          <TextInput
            autoFocus
            ref={inputRef}
            value={searchQuery}
            onChangeText={onSearchChange}
            placeholder={entity
              ? t('rooms.searchIn', 'Search in {{name}}', { name: entity.name })
              : t('rooms.searchPlain', 'Search')}
            placeholderTextColor={c.textGhost}
            selectionColor={c.accent}
            style={b.input}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            underlineColorAndroid="transparent"
          />
          {!!searchQuery && (
            <Pressable
              onPress={clearQuery}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('rooms.clearSearch', 'Clear search')}
            >
              <Feather name="x" size={16} color={c.textSecondary} />
            </Pressable>
          )}
        </View>
      </>
    );
  } else if (view === 'entity') {
    const kind = entity.kindLabel || (entity.type === 'server' ? t('rooms.server', 'Server')
      : entity.type === 'assistant' ? kindLabelOf(entity)
      : t('rooms.contact', 'Contact'));
    content = (
      <>
        <PillButton
          theme={theme}
          icon="chevron-left"
          label={inSub ? t('rooms.allServerRooms', 'All rooms of {{name}}', { name: entityProp.name }) : t('rooms.allConversations', 'All rooms')}
          onPress={onClearEntity}
        />
        {/* The name opens the entity's details; ⋮ opens its actions. */}
        <TitleChip theme={theme} onPress={onEntityInfo || onEntityActions}>
          <EntityAvatar entity={entity} theme={theme} />
          <View style={b.chipText}>
            <Text style={b.titleText} numberOfLines={1}>{entity.name}</Text>
            <Text style={b.kindText} numberOfLines={1}>{kind}</Text>
          </View>
        </TitleChip>
        <View style={b.actions}>
          <PillButton theme={theme} icon="search" label={t('rooms.search', 'Search rooms')} onPress={onOpenSearch} />
          <PillButton theme={theme} icon="more-vertical" label={t('rooms.entityActions', 'More actions')} onPress={onEntityActions} />
        </View>
      </>
    );
  } else {
    content = (
      <>
        <LogoOrCall size={BAR.logo} theme={theme} style={LOGO_STYLE}><Logo size={BAR.logo} theme={theme} style={LOGO_STYLE} /></LogoOrCall>
        <Text style={[b.plainTitle, st.rootTitle]} numberOfLines={1} accessibilityRole="header">
          {t('rooms.title', 'Rooms')}
        </Text>
        {lockOn && <LockButton theme={theme} onPress={lockNow} />}
        {/* Round 122 (asked): Autonomy from here, with what waits for your OK on its corner. */}
        <AutonomyButton theme={theme} />
        <PillButton theme={theme} icon="search" label={t('rooms.search', 'Search rooms')} onPress={onOpenSearch} />
      </>
    );
  }

  // Inside a server (server mode): the server where the logo was, as on the
  // Notebook and Settings tabs; ✕ leaves it.
  if (!entitySelection && !inSub && view === 'entity' && entity?.type === 'server' && entity.instanceId) {
    return (
      <GestureDetector gesture={gesture}>
        <View collapsable={false} style={{ backgroundColor: c.bgBase, zIndex: 2 }}>
          <SpaceBrand theme={theme} space={entity} onExit={onClearEntity} right={(
            <>
              {/* Round 122: the SERVER's autonomy — its rooms' goals, and its approvals. */}
              <AutonomyButton theme={theme} server={entity} />
              <PillButton theme={theme} icon="search" label={t('rooms.search', 'Search rooms')} onPress={onOpenSearch} />
            </>
          )} />
        </View>
      </GestureDetector>
    );
  }

  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={[b.bar, { backgroundColor: c.bgBase, zIndex: 2 }]}>
        {content}
      </View>
    </GestureDetector>
  );
}

const st = StyleSheet.create({
  rootTitle: { fontSize: 22, marginLeft: 4 },
  avatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: AVATAR / 2 },
  avatarGlyph: { fontSize: 12 },
  avatarInit: { fontSize: 11, fontWeight: '700' },
});

export default memo(RoomsHeader);
