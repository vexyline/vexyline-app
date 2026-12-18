import { transcriptionConnection } from '../../services/llm/transcribe';
import { t as tx } from '../../i18n';
import { notify } from '../../ui/notifyStore';
import React, { memo } from 'react';
import { Text, StyleSheet } from 'react-native';
import { PickerSheet } from '../settings/SettingsPrimitives';
import AssistantPickerSheet from '../rooms/AssistantPickerSheet';
import RoomInfoSheet from './sheets/RoomInfoSheet';
import RoomActionsSheet from './sheets/RoomActionsSheet';
import RoomSettingsSheet from './sheets/RoomSettingsSheet';
import ConfirmDialog from '../ui/ConfirmDialog';

/**
 * Every overlay the room owns, in one place and out of the screen's render
 * path. Each sheet is mounted only after it has been opened once
 * (`sheets.mounted`), so entering a room costs nothing for sheets the user
 * never touches.
 */
function RoomSheets({
  sheets, t, langOptions, settings, updateSettings, assistantOptions, onPickAssistant,
  activeRoom, participants, roomTitle, actionContext, onOpenParticipant, onInfoClosed, onRemoveAssistant,
  onRename, onAvatarChange, onTranslatePick,
  confirm, onConfirm, onCancelConfirm,
}) {
  return (
    <>
      <PickerSheet
        visible={!!sheets.translateFor}
        onClose={sheets.closeTranslatePicker}
        title={t('room.message.translateTo', 'Translate to')}
        data={langOptions}
        selectedId={settings.targetLang}
        snapTo={0.7}
        renderLeading={(i) => <Text style={s.flag}>{i.flag}</Text>}
        renderMeta={(i) => i.name}
        onSelect={(i) => {
          // A voice message (round 83): its transcript is translated, and the bubble shows it.
          if (sheets.translateFor?.voiceTranslate) {
            // eslint-disable-next-line global-require
            require('../../services/speech/transcribeAudio').translateVoiceMessage(sheets.translateFor, i.id)
              .catch((e) => notify({ kind: 'error', icon: 'alert-triangle', text: tx('room.transcribe.translateFailed', 'Could not translate it — is translation set up (Settings → Translation)?'), detail: e?.detail || null }));
          } else onTranslatePick(sheets.translateFor, i.id);
          sheets.closeTranslatePicker();
        }}
      />

      {/* Invite an assistant into this conversation: one answers per room, so
          picking another replaces it (the room keeps its messages). */}
      <AssistantPickerSheet
        visible={sheets.assistantPicker}
        onClose={sheets.closeAssistantPicker}
        assistants={assistantOptions || []}
        multiple
        // Already in the room: shown ticked, not offered again.
        selectedIds={activeRoom?.assistantIds || (activeRoom?.assistantId ? [activeRoom.assistantId] : [])}
        title={t('room.actions.addAssistants', 'Add assistants')}
        subtitle={t('room.actions.addAssistantsHint', 'Pick one or several. The first answers by default; mention others with @Name.')}
        onConfirm={(ids) => { sheets.closeAssistantPicker(); onPickAssistant?.(ids); }}
      />

      <PickerSheet
        visible={sheets.sttPicker}
        onClose={sheets.closeStt}
        title={t('room.stt.spokenLanguage', 'I am speaking')}
        // A recognition provider detects the language itself: the choice only
        // steers the live words shown while you speak.
        subtitle={transcriptionConnection() ? t('room.stt.providerDetects', 'Your speech-to-text provider detects the language by itself — this only helps the live preview.') : undefined}
        data={langOptions}
        selectedId={settings.sttHint}
        snapTo={0.7}
        renderLeading={(i) => <Text style={s.flag}>{i.flag}</Text>}
        onSelect={(i) => { updateSettings({ sttHint: i.id }); sheets.closeStt(); }}
      />

      {sheets.mounted.info && (
        <RoomInfoSheet
          visible={sheets.info}
          onClose={sheets.closeInfo}
          onClosed={onInfoClosed}
          room={activeRoom}
          participants={participants}
          onOpenParticipant={onOpenParticipant}
          onRemoveAssistant={onRemoveAssistant}
          startInRename={sheets.infoRename}
          onRename={onRename}
          onAvatarChange={onAvatarChange}
        />
      )}

      {sheets.mounted.actions && (
        <RoomActionsSheet
          visible={sheets.actions}
          onClose={sheets.closeActions}
          context={actionContext}
        />
      )}

      {sheets.mounted.settings && (
        <RoomSettingsSheet
          visible={sheets.settings}
          onClose={sheets.closeSettings}
          roomId={activeRoom?.id}
          title={roomTitle}
        />
      )}

      <ConfirmDialog
        visible={!!confirm}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel={confirm?.confirmLabel}
        destructive={confirm?.destructive}
        onConfirm={onConfirm}
        onCancel={onCancelConfirm}
      />
    </>
  );
}

const s = StyleSheet.create({ flag: { fontSize: 22 } });

export default memo(RoomSheets);
