/**
 * RoomSettingsSheet — per-conversation translation behaviour.
 *
 * Everything here writes through useRoomSettings, so the room is the single
 * source of truth. When auto-detection lands, "I speak" collapses into a
 * read-only readout of what was detected and this sheet doesn't move.
 */
import { t as tx } from '../../../i18n';
import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '../../../theme';
import BottomSheet from '../../ui/BottomSheet';
import { Card, Row, Footnote, SectionHeader, PickerSheet, Toggle, ChoiceLine } from '../../settings/SettingsPrimitives';
import { VOICE_INPUTS, voiceInputOf, setVoiceInput, voiceInputLabel, voiceInputHint } from '../../../features/voice/voiceInput';
import { LANGUAGES, getLanguage } from '../../../constants/languages';
import { useRoomSettings } from '../../../features/room/useRoomSettings';
import {
  TRANSLATION_MODES, FORMALITY_OPTIONS, DOMAIN_OPTIONS,
} from '../../../constants/roomSettings';
import useT from '../../../i18n/useT';
import { useDispatch, useSelector } from 'react-redux';
import { updateRoomMeta } from '../../../store/slices/roomsSlice';
import { setRoomListen } from '../../../services/server/roomSync';
import { serverText } from '../../../services/server/protocol';
import { notify } from '../../../ui/notifyStore';
import { listenFor } from '../../../features/room/listen';

const langOptions = LANGUAGES.map(l => ({ id: l.code, label: l.nativeName || l.name, name: l.name, flag: l.flag }));

export default function RoomSettingsSheet({ visible, onClose, roomId, title }) {
  // When its assistants answer (round 85): the room's choice, kept by its host when it has one.
  const dispatch = useDispatch();
  const roomRec = useSelector(st => (st.rooms.rooms || []).find(r => r.id === roomId) || null);
  const voiceInput = useSelector(st => voiceInputOf(st.ui));   // round 96: the one voice input choice
  const hasAssistants = !!roomRec && (!!roomRec.isAssistantRoom || !!roomRec.serverId || (roomRec.assistantIds || []).length > 0);
  const shared = !!roomRec && (!!roomRec.serverId || !!roomRec.guestOf || (roomRec.guestIds || []).length > 0);
  const listen = listenFor(roomRec, shared);
  const chooseListen = async (v) => {
    if (!roomRec || v === listen) return;
    const was = roomRec.listen || null;
    dispatch(updateRoomMeta({ roomId, changes: { listen: v } }));
    if (!roomRec.sync) return;
    try { await setRoomListen(roomRec, v); } catch (e) {
      dispatch(updateRoomMeta({ roomId, changes: { listen: was } }));
      notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) || tx('room.settings.listenFailed', 'Could not change it — is the host reachable?') });
    }
  };
  const theme = useTheme();
  const t = useT();
  const [s, update] = useRoomSettings(roomId);
  const [picker, setPicker] = useState(null); // 'source' | 'target' | 'mode' | 'formality' | 'domain'

  const src = getLanguage(s.sourceLang);
  const tgt = getLanguage(s.targetLang);
  // The room's own choice, or "As in Settings" (round 38 M5).
  const own = s.translationModeOwn || 'default';
  const mode = TRANSLATION_MODES.find(m => m.id === own);
  const off  = s.translationMode === 'off';

  const header = (
    <View style={st.header}>
      <View style={{ flex: 1 }}>
        <Text style={[st.title, { color: theme.colors.textPrimary }]}>{tx('room.ui.roomSettingsSheet.conversationSettings', 'Room settings')}</Text>
        <Text style={[st.sub, { color: theme.colors.textGhost }]} numberOfLines={1}>{title || tx('room.ui.roomSettingsSheet.thisRoomOnly', 'This room only')}</Text>
      </View>
      <Feather name="x" size={19} color={theme.colors.textSecondary} onPress={onClose} />
    </View>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} snapTo={0.72} header={header}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
        <SectionHeader title={tx('room.ui.roomSettingsSheet.languages', 'Languages')} />
        <Card>
          <Row icon="corner-up-right" label={tx('room.ui.roomSettingsSheet.iSpeak', 'I speak')}
               value={s.autoDetectSource ? 'Detected automatically' : `${src?.flag || ''} ${src?.nativeName || s.sourceLang}`}
               onPress={s.autoDetectSource ? undefined : () => setPicker('source')}
               disabled={s.autoDetectSource} />
          <Row icon="zap" label={tx('room.ui.roomSettingsSheet.detectLanguage', 'Detect language')}
               value="Guess who's speaking from the audio and text"
               right={<Toggle value={s.autoDetectSource}
                              onValueChange={(v) => update({ autoDetectSource: v, sttLang: v ? 'auto' : s.sourceLang })}
 />} />
          <Row icon="corner-down-left" label={tx('room.ui.roomSettingsSheet.translateTo', 'Translate to')}
               value={`${tgt?.flag || ''} ${tgt?.nativeName || s.targetLang}`}
               onPress={() => setPicker('target')} />
        </Card>

        {!!Object.keys(s.langRoutes || {}).length && (
          <Card>
            {Object.entries(s.langRoutes).map(([from, to]) => (
              <Row key={from}
                   icon="repeat"
                   label={`${getLanguage(from)?.flag || ''} → ${getLanguage(to)?.flag || ''}`}
                   value={t('room.settings.routeValue', '')}
                   right={<Feather name="x" size={16} color={theme.colors.textGhost}
                                   onPress={() => {
                                     const next = { ...s.langRoutes };
                                     delete next[from];
                                     update({ langRoutes: next });
                                   }} />} />
            ))}
          </Card>
        )}

        <SectionHeader title={tx('room.ui.roomSettingsSheet.translation', 'Translation')} />
        <Card>
          <Row icon="repeat" label={tx('room.ui.roomSettingsSheet.whatGetsTranslated', 'What gets translated')} value={mode?.label} onPress={() => setPicker('mode')} />
          <Row icon="activity" label={tx('room.ui.roomSettingsSheet.translateWhileSpeaking', 'Translate while speaking')}
               value="Partial bubbles update live instead of only at the end"
               right={<Toggle value={s.liveTranslate && !off} disabled={off}
                              onValueChange={(v) => update({ liveTranslate: v })}
 />} />
          <Row icon="volume-2" label={tx('room.ui.roomSettingsSheet.speakTranslations', 'Speak translations')} value="Read incoming messages aloud in your language"
               right={<Toggle value={s.speakTranslations} disabled={off}
                              onValueChange={(v) => update({ speakTranslations: v })}
 />} />
        </Card>

        {/* Round 85 (asked for): when the room's assistants answer. */}
        {hasAssistants && (<>
          <SectionHeader title={tx('room.settings.listenTitle', 'Assistants here answer')} />
          <Card>
            <Row icon="at-sign" label={tx('room.settings.listenMention', 'When @mentioned')}
                 value={tx('room.settings.listenMentionHint', 'Only a message that calls on them by name')}
                 right={listen === 'mention' ? <Feather name="check" size={18} color={theme.colors.accent} /> : null}
                 onPress={() => chooseListen('mention')} />
            <Row icon="message-circle" label={tx('room.settings.listenAll', 'Every message')}
                 value={tx('room.settings.listenAllHint', 'They read everything and decide whether to write')}
                 right={listen === 'all' ? <Feather name="check" size={18} color={theme.colors.accent} /> : null}
                 onPress={() => chooseListen('all')} />
          </Card>
          <Footnote>{shared
            ? tx('room.settings.listenFootShared', 'With other people here, the default is "When @mentioned".')
            : tx('room.settings.listenFootOwn', 'Your own room with an assistant: by default it answers every message.')}</Footnote>
        </>)}

        {/* Round 83: voice messages transcribed as they come — this room's choice, else Settings → Rooms.
            Round 96: how the mic listens — the SAME choice as Settings → Rooms (one setting, never two). */}
        <SectionHeader title={tx('room.settings.voiceTitle2', 'Voice')} />
        <Card>
          <ChoiceLine first icon="mic" label={tx('voice.input.label', 'Voice input')} options={VOICE_INPUTS} value={voiceInput}
            onChange={(m) => setVoiceInput(dispatch, m)} format={(m) => voiceInputLabel(tx, m)} />
          <Text style={{ fontSize: 12, lineHeight: 17, color: theme.colors.textGhost, paddingHorizontal: 14, paddingBottom: 10 }}>{`${voiceInputHint(tx, voiceInput)} · ${tx('voice.input.everywhere', 'The same in every room')}`}</Text>
          <Row icon="type" label={tx('room.settings.transcribeVoice', 'Transcribe automatically')}
               value={s.transcribeVoiceOwn == null
                 ? tx('room.settings.transcribeAsSettings', 'As in Settings → Rooms ({{state}})', { state: s.transcribeVoice ? tx('room.settings.stateOn', 'on') : tx('room.settings.stateOff', 'off') })
                 : tx('room.settings.transcribeOwn', 'This room only')}
               right={<Toggle value={s.transcribeVoice} onValueChange={(v) => update({ transcribeVoice: v })} />} />
        </Card>

        <SectionHeader title={tx('room.ui.roomSettingsSheet.tone', 'Tone')} hint={tx('room.ui.roomSettingsSheet.appliedByTheOnDevice', 'Applied by the on-device model and the server')} />
        <Card>
          <Row icon="user-check" label={tx('room.ui.roomSettingsSheet.formality', 'Formality')} disabled={off}
               value={FORMALITY_OPTIONS.find(f => f.id === s.formality)?.label}
               onPress={off ? undefined : () => setPicker('formality')} />
          <Row icon="book-open" label={tx('room.ui.roomSettingsSheet.domain', 'Domain')} disabled={off}
               value={DOMAIN_OPTIONS.find(d => d.id === s.domain)?.label}
               onPress={off ? undefined : () => setPicker('domain')} />
        </Card>

        <Footnote>
          {tx('room.ui.roomSettingsSheet.appliesToThisConversationOnly', 'Applies to this room only. MLKit and the phrase dictionary ignore tone —\n          formality and domain take effect on the on-device model and the server.')}
        </Footnote>
      </ScrollView>

      <PickerSheet
        visible={picker === 'source' || picker === 'target'}
        onClose={() => setPicker(null)}
        title={picker === 'source' ? tx('room.ui.roomSettingsSheet.iSpeak', 'I speak') : tx('room.ui.roomSettingsSheet.translateTo', 'Translate to')}
        data={langOptions} snapTo={0.7}
        selectedId={picker === 'source' ? s.sourceLang : s.targetLang}
        renderLeading={(i) => <Text style={{ fontSize: 22 }}>{i.flag}</Text>}
        renderMeta={(i) => i.name}
        onSelect={(i) => { update(picker === 'source' ? { sourceLang: i.id } : { targetLang: i.id }); setPicker(null); }}
      />

      <PickerSheet
        visible={picker === 'mode'} onClose={() => setPicker(null)}
        title={tx('room.ui.roomSettingsSheet.whatGetsTranslated', 'What gets translated')} data={TRANSLATION_MODES} selectedId={own} snapTo={0.45}
        renderMeta={(i) => i.meta}
        onSelect={(i) => { update({ translationMode: i.id === 'default' ? null : i.id }); setPicker(null); }}
      />
      <PickerSheet
        visible={picker === 'formality'} onClose={() => setPicker(null)}
        title={tx('room.ui.roomSettingsSheet.formality', 'Formality')} data={FORMALITY_OPTIONS} selectedId={s.formality} snapTo={0.4}
        renderMeta={(i) => i.meta}
        onSelect={(i) => { update({ formality: i.id }); setPicker(null); }}
      />
      <PickerSheet
        visible={picker === 'domain'} onClose={() => setPicker(null)}
        title={tx('room.ui.roomSettingsSheet.domain', 'Domain')} data={DOMAIN_OPTIONS} selectedId={s.domain} snapTo={0.5}
        renderMeta={(i) => i.meta}
        onSelect={(i) => { update({ domain: i.id }); setPicker(null); }}
      />
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 },
  title: { fontSize: 17, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 2 },
});
