import { ScreenHeader } from '../../components/chrome/BarKit';
import { instantBack } from '../../features/navigation/instantBack';
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View, Text, StyleSheet, Pressable, TextInput, ActivityIndicator, ScrollView,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useDispatch, useSelector } from 'react-redux';

import { useTheme } from '../../theme';
import { useT } from '../../i18n/useT';
import { addRoom, setActiveRoom, setParticipants, updateRoomMeta } from '../../store/slices/roomsSlice';
import { createServerRoom } from '../../services/server/serverSync';
import { generateRoomCode, generateLocalId } from '../../utils/guestId';
import { LANGUAGES, getLanguage } from '../../constants/languages';
import { DEFAULT_ROOM_SETTINGS, TRANSLATION_MODES } from '../../constants/roomSettings';
import { Row, PickerSheet } from '../../components/settings/SettingsPrimitives';
import useScreenInsets from '../../navigation/useScreenInsets';
import { enableSync } from '../../services/server/roomSync';
import { serverText } from '../../services/server/protocol';
import { notify } from '../../ui/notifyStore';
import AdvancedSettings from '../../components/common/AdvancedSettings';
import { ensureEncryption } from '../../services/e2e/e2e';
import * as K from '../../services/wallet/keyring';

const langOptions = LANGUAGES.map(l => ({
  id: l.code,
  label: l.nativeName || l.name,
  name: l.name,
  flag: l.flag,
}));

const NO_HOSTS = [];

export default function NewRoomScreen({ navigation, route }) {
  const theme = useTheme();
  const dispatch = useDispatch();
  const t = useT();
  const insets = useScreenInsets();
  const s = makeStyles(theme);

  const { isGuest, user, guestDisplayName, guestId } = useSelector(st => st.auth);
  const defaultSourceLang = useSelector(st => st.ui.defaultSourceLang);
  const defaultTargetLang = useSelector(st => st.ui.defaultTargetLang);

  const [title, setTitle] = useState('');
  // IN A SERVER (round 35 S6): the same screen, made on the server — in a
  // space (or none) instead of "where".
  const serverId = route?.params?.serverId || null;
  const server = useSelector(st => (serverId ? (st.contacts?.servers || []).find(x => x.id === serverId) : null)) || null;
  const [spaceId, setSpaceId] = useState(route?.params?.spaceId || null);
  // Assistants that join the room at once (round 36 S5/S9): the server's and
  // the space's DEFAULT assistants, plus the one it was made with — those
  // that are yours (an assistant runs on its owner's phone).
  const contactsAll = useSelector(st => st.contacts?.contacts) || NO_HOSTS;
  const serverAssistants = useMemo(() => {
    if (!server) return NO_HOSTS;
    const ids = new Set((server.assistants || []).map(a => a.id));
    return contactsAll.filter(c => c.type === 'assistant' && ids.has(c.id));
  }, [server, contactsAll]);
  const withAssistant = route?.params?.assistantId || null;
  const defaultsFor = useCallback((sp) => {
    const space = (server?.spaces || []).find(x => x.id === sp);
    return new Set([...(server?.defaultAssistants || []), ...(space?.defaultAssistants || []), ...(withAssistant ? [withAssistant] : [])]);
  }, [server, withAssistant]);
  const [picked, setPicked] = useState(() => defaultsFor(route?.params?.spaceId || null));
  useEffect(() => { setPicked(defaultsFor(spaceId)); }, [spaceId, defaultsFor]);
  // WHERE the room lives (round 31 L12): this phone, or kept in step with a
  // linked host (its rooms sync to your other devices there).
  const hosts = useSelector(st => st.instances?.list) || NO_HOSTS;
  const [where, setWhere] = useState('local');
  const [loading, setLoading] = useState(false);
  // Round 96: end-to-end encrypted (on a host only; fixed once made).
  const [secret, setSecret] = useState(false);
  // Round 124: which key set its keys come from (Main unless picked) — no words typed again.
  const [sets, setSets] = useState(K.keySetsNow());
  const [keySet, setKeySet] = useState(null);
  useEffect(() => { const read = () => K.keySets().then(x => setSets([...x])).catch(() => {}); read(); return K.onKeys(read); }, []);
  const chosenSet = keySet || sets.find(k => k.main)?.id || null;
  // Ready to encrypt on that host: the keys come from the key sets here (made from Main when the host
  // has none). Only words that are on no key set here send you to Encryption.
  const readyToEncrypt = useCallback(async (instanceId) => {
    const r = await ensureEncryption(instanceId).catch(e => ({ ok: false, error: e }));
    if (r.ok) return true;
    notify(r.needWords
      ? { kind: 'info', icon: 'key', text: t('e2e.needWords', 'Your encrypted rooms on this host open with 12 words that are not on this device — add them under Key sets.') }
      : { kind: 'error', icon: 'alert-circle', text: serverText(r.error) });
    if (r.needWords) navigation.navigate('Settings', { screen: 'SettingsEncryption', params: { importSet: true }, initial: false });
    return false;
  }, [t, navigation]);
  const [picker, setPicker] = useState(null); // 'source' | 'target' | 'mode'
  const [settings, setSettings] = useState({
    ...DEFAULT_ROOM_SETTINGS,
    sourceLang: defaultSourceLang || 'en',
    targetLang: defaultTargetLang || 'es',
  });

  const patch = useCallback((p) => setSettings(prev => ({ ...prev, ...p })), []);

  const displayName = isGuest ? (guestDisplayName || 'Guest') : (user?.displayName || 'User');
  const userId = isGuest ? guestId : user?.id;
  const src = getLanguage(settings.sourceLang);
  const tgt = getLanguage(settings.targetLang);
  const mode = TRANSLATION_MODES.find(m => m.id === (settings.translationMode || 'default'));

  const handleCreate = useCallback(async () => {
    setLoading(true);
    if (server) {
      // Round 97: a server's room may be encrypted too.
      if (secret && !(await readyToEncrypt(server.instanceId))) { setLoading(false); return; }
      try {
        const made = await createServerRoom(server, title.trim() || t('room.new.untitled', 'room'), { spaceId, e2e: secret, keySet: secret ? chosenSet : null });
        if (made) {
          const add = serverAssistants.filter(a => picked.has(a.id));
          if (add.length) {
            const main = (withAssistant && add.find(a => a.id === withAssistant)) || add[0];
            dispatch(updateRoomMeta({ roomId: made.id, changes: {
              assistantId: main.id, assistantIds: add.map(a => a.id), participantIds: add.map(a => a.id),
              // Made WITH an assistant: it answers every message; defaults answer when @mentioned.
              isAssistantRoom: !!withAssistant, assistant: main,
            } }));
          }
          navigation.replace('Room', { roomId: made.id, roomCode: made.code });
        } else instantBack(navigation);
      } catch (e) {
        notify({ kind: 'error', icon: 'alert-circle', text: serverText(e) });
      } finally { setLoading(false); }
      return;
    }
    const encrypted = secret && where !== 'local';
    if (encrypted && !(await readyToEncrypt(where))) { setLoading(false); return; }
    const room = {
      id: generateLocalId(),
      code: generateRoomCode(),
      ...(encrypted ? { e2e: true } : {}),
      title: title.trim() || null,
      mode: 'live',
      aiMode: 'silent',
      sourceLang: settings.sourceLang,
      targetLang: settings.targetLang,
      settings,
      hostUserId: userId,
      avatarColor: theme.colors.accentMuted,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isLocal: true,
    };

    dispatch(addRoom(room));
    dispatch(setActiveRoom(room));
    dispatch(setParticipants([{
      userId,
      displayName,
      sourceLang: settings.sourceLang,
      targetLang: settings.targetLang,
      joinedAt: new Date().toISOString(),
      isHost: true,
    }]));
    setLoading(false);
    navigation.replace('Room', { roomId: room.id, roomCode: room.code });
    // On a host: made there and followed (in the background — the room is already open).
    if (where !== 'local') {
      const host = hosts.find(h => h.id === where);
      enableSync(room.id, where, { e2e: encrypted, keySet: encrypted ? chosenSet : null }).catch(e => notify({ kind: 'error', icon: 'alert-circle', text: t('room.new.hostFailed', 'Could not put the room on {{name}} — it stays on this phone ({{why}})', { name: host?.name || '', why: serverText(e) }) }));
    }
  }, [title, settings, userId, displayName, dispatch, navigation, theme.colors.accentMuted, where, hosts, t, server, spaceId, serverAssistants, picked, withAssistant, secret, readyToEncrypt, chosenSet]);

  return (
    <View style={[s.container, { paddingBottom: insets.bottom, paddingTop: insets.top }]}>
      {/* The app's own header, like every other screen. */}
      <ScreenHeader theme={theme} onBack={() => instantBack(navigation)} backLabel={t('common.close', 'Close')}
        title={t('room.new.title', 'New room')}
        subtitle={server ? t('room.new.inServer', 'In {{name}}', { name: server.name }) : t('room.new.subtitle', 'Name it, choose who joins')}
        icon={server ? 'hash' : 'message-square'} />

      {/* Body: as tall as its content; when there is more than fits, it scrolls
          and Start stays pinned at the bottom (round 38 U6). */}
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Optional name */}
        <View style={s.nameBlock}>
          <Text style={s.fieldLabel}>{t('room.new.name', 'Name')}</Text>
          <View style={[s.nameRow, { borderColor: theme.colors.border }]}>
            <Feather name="hash" size={15} color={theme.colors.textSecondary} style={s.nameIcon} />
            <TextInput
              style={[s.nameInput, { color: theme.colors.textPrimary }]}
              value={title}
              onChangeText={setTitle}
              placeholder={t('room.new.namePlaceholder', 'Team standup…')}
              placeholderTextColor={theme.colors.textGhost}
              maxLength={80}
              returnKeyType="done"
              onSubmitEditing={handleCreate}
              accessibilityLabel={t('room.new.nameA11y', 'Room name')}
            />
          </View>
          <Text style={s.fieldHint}>
            {t('room.new.nameHint', 'Optional — leave blank to start right away')}
          </Text>
        </View>

        {/* Advanced: language + mode — personal, so not for a server's room (round 38 U6). */}
        {!server && <AdvancedSettings label={t('room.new.advanced', 'Language settings')}>
          <View style={[s.advancedBody, { backgroundColor: theme.colors.bgElevated, borderColor: theme.colors.border }]}>
            <Row
              icon="corner-up-right"
              label={t('room.new.source', 'I speak')}
              value={
                settings.autoDetectSource
                  ? t('room.new.autoDetect', 'Detected automatically')
                  : `${src?.flag || ''} ${src?.nativeName || settings.sourceLang}`
              }
              onPress={settings.autoDetectSource ? undefined : () => setPicker('source')}
              disabled={settings.autoDetectSource}
            />
            <Row
              icon="corner-down-left"
              label={t('room.new.target', 'Translate to')}
              value={`${tgt?.flag || ''} ${tgt?.nativeName || settings.targetLang}`}
              onPress={() => setPicker('target')}
            />
            <Row
              icon="repeat"
              label={t('room.new.mode', 'What gets translated')}
              value={mode?.label}
              onPress={() => setPicker('mode')}
            />
          </View>
        </AdvancedSettings>}

        {/* In a server: which space it goes in. */}
        {!!server && (
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>{t('room.new.space', 'Space')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[{ id: null, name: t('room.new.noSpace', 'No space') }, ...(server.spaces || [])].map(o => {
                const on = spaceId === o.id;
                return (
                  <Pressable key={o.id || 'none'} onPress={() => setSpaceId(o.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1,
                      borderColor: on ? theme.colors.accent : theme.colors.border, backgroundColor: on ? theme.colors.accentMuted : 'transparent' }}>
                    <Feather name={o.id ? 'folder' : 'minus'} size={13} color={on ? theme.colors.accent : theme.colors.textSecondary} />
                    <Text style={{ fontSize: 13, fontWeight: '700', color: on ? theme.colors.accent : theme.colors.textSecondary }} numberOfLines={1}>{o.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={s.fieldHint}>{t('servers.space.newRoomBody', 'Everyone in the server who can see rooms will see it.')}</Text>
          </View>
        )}
        {!!server && serverAssistants.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={s.fieldLabel}>{t('room.new.assistants', 'Assistants')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {serverAssistants.map(a => {
                const on = picked.has(a.id);
                return (
                  <Pressable key={a.id} onPress={() => setPicked(cur => { const n = new Set(cur); if (n.has(a.id)) n.delete(a.id); else n.add(a.id); return n; })}
                    accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1,
                      borderColor: on ? (a.avatarColor || theme.colors.llm) : theme.colors.border, backgroundColor: on ? `${a.avatarColor || theme.colors.llm}22` : 'transparent' }}>
                    <Feather name={on ? 'check' : 'zap'} size={13} color={on ? (a.avatarColor || theme.colors.llm) : theme.colors.textSecondary} />
                    <Text style={{ fontSize: 13, fontWeight: '700', color: on ? theme.colors.textPrimary : theme.colors.textSecondary }} numberOfLines={1}>{a.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={s.fieldHint}>{t('room.new.assistantsHint', 'Ticked ones join the room now (the server\'s and the space\'s defaults are ticked).')}</Text>
          </View>
        )}

        {/* Where it lives: this phone, or a linked host. */}
        {!server && <View style={{ gap: 8 }}>
          <Text style={s.fieldLabel}>{t('room.new.where', 'Where')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[{ id: 'local', name: t('room.new.thisPhone', 'This phone'), icon: 'smartphone' }, ...hosts.map(h => ({ id: h.id, name: h.name, icon: h.mode === 'hosted' ? 'cloud' : 'globe' }))].map(o => {
              const on = where === o.id;
              return (
                <Pressable key={o.id} onPress={() => setWhere(o.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1,
                    borderColor: on ? theme.colors.accent : theme.colors.border, backgroundColor: on ? theme.colors.accentMuted : 'transparent' }}>
                  <Feather name={o.icon} size={13} color={on ? theme.colors.accent : theme.colors.textSecondary} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: on ? theme.colors.accent : theme.colors.textSecondary }} numberOfLines={1}>{o.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={s.fieldHint}>
            {where === 'local'
              ? t('room.new.localHint', 'Stays on this phone. You can keep it in sync with a host later (⋮ → Keep in sync).')
              : t('room.new.hostHint2', 'Kept in step with this host: your other devices there see it. Share its code (room ⋮ → Room code) to bring people in.')}
          </Text>
        </View>}

        {/* Round 96: end-to-end encryption — only on a host (on this phone it never leaves anyway). */}
        {(server || where !== 'local') && (
          <Pressable onPress={() => setSecret(v => !v)} accessibilityRole="switch" accessibilityState={{ checked: secret }}
            style={[s.e2eCard, { borderColor: secret ? theme.colors.accent : theme.colors.border, backgroundColor: secret ? theme.colors.accentMuted : theme.colors.bgElevated }]}>
            <View style={[s.e2eIcon, { backgroundColor: secret ? theme.colors.accent : theme.colors.bgBase }]}>
              <Feather name="lock" size={16} color={secret ? theme.colors.bgBase : theme.colors.textSecondary} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.colors.textPrimary }}>{t('e2e.toggle', 'End-to-end encrypted')}</Text>
              <Text style={s.fieldHint}>
                {secret
                  ? t('e2e.toggleOn', 'Only its members\' devices can read it — not the host. Translation and assistants work on your device only.')
                  : server
                    ? t('e2e.toggleOffServer', 'Messages and files sealed on members\' devices; the room\'s name stays visible in the server. Cannot be changed later.')
                    : t('e2e.toggleOff', 'Messages, files and the name sealed on your devices. Cannot be changed later.')}
              </Text>
            </View>
            <View style={[s.e2eCheck, { borderColor: secret ? theme.colors.accent : theme.colors.border, backgroundColor: secret ? theme.colors.accent : 'transparent' }]}>
              {secret && <Feather name="check" size={13} color={theme.colors.bgBase} />}
            </View>
          </Pressable>
        )}
        {/* Round 124: which key set it uses — any key set on this device (Main unless picked). */}
        {secret && (server || where !== 'local') && sets.length > 1 && (
          <View style={{ gap: 6 }}>
            <Text style={s.fieldHint}>{t('e2e.whichKeys', 'Keys from')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {sets.map(k => {
                const on = chosenSet === k.id;
                return (
                  <Pressable key={k.id} onPress={() => setKeySet(k.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                    style={[s.keyChip, { borderColor: on ? theme.colors.accent : theme.colors.border, backgroundColor: on ? theme.colors.accentMuted : theme.colors.bgElevated }]}>
                    <Feather name={k.main ? 'shield' : 'key'} size={13} color={on ? theme.colors.accent : theme.colors.textSecondary} />
                    <Text style={{ fontSize: 13.5, fontWeight: on ? '600' : '400', color: on ? theme.colors.textPrimary : theme.colors.textSecondary }} numberOfLines={1}>{k.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Footer CTA */}
      <View style={[s.footer, { paddingBottom: 16 }]}>
        <Pressable
          style={({ pressed }) => [s.createBtn, { backgroundColor: theme.colors.accent }, pressed && { opacity: 0.88 }]}
          onPress={handleCreate}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel={t('room.new.start', 'Start room')}
        >
          {loading ? (
            <ActivityIndicator color={theme.colors.bgBase} />
          ) : (
            <>
              <Feather name="arrow-right-circle" size={18} color={theme.colors.bgBase} />
              <Text style={s.createBtnText}>{t('room.new.start', 'Start room')}</Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Language pickers — kept outside AdvancedSettings so they portal over the whole screen */}
      <PickerSheet
        visible={picker === 'source' || picker === 'target'}
        onClose={() => setPicker(null)}
        title={picker === 'source' ? t('room.new.source', 'I speak') : t('room.new.target', 'Translate to')}
        data={langOptions}
        snapTo={0.7}
        selectedId={picker === 'source' ? settings.sourceLang : settings.targetLang}
        renderLeading={(i) => <Text style={{ fontSize: 22 }}>{i.flag}</Text>}
        renderMeta={(i) => i.name}
        onSelect={(i) => {
          patch(picker === 'source' ? { sourceLang: i.id } : { targetLang: i.id });
          setPicker(null);
        }}
      />
      <PickerSheet
        visible={picker === 'mode'}
        onClose={() => setPicker(null)}
        title={t('room.new.mode', 'What gets translated')}
        data={TRANSLATION_MODES}
        selectedId={settings.translationMode || 'default'}
        snapTo={0.4}
        renderMeta={(i) => i.meta}
        onSelect={(i) => { patch({ translationMode: i.id === 'default' ? null : i.id }); setPicker(null); }}
      />
    </View>
  );
}

function makeStyles(theme) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.bgBase },

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 0.5,
      borderBottomColor: theme.colors.border,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.colors.textPrimary,
    },

    body: {
      paddingHorizontal: 20,
      paddingTop: 24,
      paddingBottom: 8,
      gap: 16,
    },

    // Name field
    nameBlock: { gap: 8 },
    fieldLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.colors.textSecondary,
      letterSpacing: 0.4,
      textTransform: 'uppercase',
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.bgInput,
      borderRadius: theme.radii.md,
      borderWidth: 1,
      paddingHorizontal: 14,
      height: 52,
    },
    nameIcon: { marginRight: 10 },
    nameInput: {
      flex: 1,
      fontSize: 16,
      padding: 0,
      height: 52,
    },
    fieldHint: {
      fontSize: 12,
      color: theme.colors.textGhost,
    },
    // Round 96: the encryption choice.
    e2eCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
    e2eIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    keyChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, maxWidth: 220 },
    e2eCheck: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },

    // Advanced
    advancedBody: {
      marginTop: 1,
      borderRadius: theme.radii.md,
      borderWidth: 0.5,
      overflow: 'hidden',
    },

    // Guest note
    guestNote: {
      flexDirection: 'row',
      gap: 8,
      alignItems: 'center',
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: theme.radii.sm || 8,
      borderWidth: 0.5,
    },
    guestNoteText: {
      fontSize: 12,
      lineHeight: 17,
    },

    // Footer
    footer: { paddingHorizontal: 20, paddingTop: 12 },
    createBtn: {
      borderRadius: theme.radii.md,
      paddingVertical: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 9,
    },
    createBtnText: {
      fontSize: 15,
      fontWeight: '700',
      color: theme.colors.bgBase,
    },
  });
}
