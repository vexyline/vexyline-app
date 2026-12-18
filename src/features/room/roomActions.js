import { store } from '../../store';
import { openReport, canReport } from '../../services/moderation/report';
/**
 * Room action registry.
 *
 * Every entry in the sheet is a declarative descriptor, so adding "Invite a
 * contact", "Add an assistant", "Mute", "Export transcript"… later means
 * appending an object here — no edits to RoomScreen or the sheet component.
 *
 * Descriptor shape:
 *   id        unique key
 *   icon      Feather icon name
 *   label(ctx) string  — go through ctx.t for i18n
 *   section   'primary' | 'invite' | 'danger'   (rendered as grouped blocks)
 *   danger    bool — renders in theme.colors.danger
 *   visible(ctx)  bool — hide for room types that don't support it
 *   run(ctx)  side effect; may open a submenu by returning a child list id
 *   children(ctx) optional array of descriptors → sheet pushes a second page
 *
 * ctx is built in RoomScreen (see buildRoomActionContext) and carries:
 *   { room, roomId, isAssistantRoom, code, t, dispatch, navigation,
 *     ui: { openInfo, openRename, openLangPicker, confirm, share, close } }
 */

// Linked servers (read when the sheet opens; lazy, so this file stays import-light).
const linkedServers = () => {
  try { return require('../../store').store.getState().instances?.list || []; } catch { return []; }   // eslint-disable-line global-require
};
const serverName = (id) => linkedServers().find(x => x.id === id)?.name || 'server';

export const ROOM_ACTIONS = [
  {
    id: 'info',
    icon: 'info',
    section: 'primary',
    label: (ctx) => ctx.t('room.actions.info', 'Room info'),
    run: (ctx) => ctx.ui.openInfo(),
  },
  {
    id: 'roomSettings',
    icon: 'sliders',
    label: (ctx) => ctx.t('room.actions.settings', 'Room settings'),
    section: 'primary',
    visible: (ctx) => !ctx.room?.isAssistantRoom,
    run: (ctx) => ctx.ui.openRoomSettings?.(),
  },
  {
    // Round 116 ("what is 'your safety code' about?"): each member's code as this device has their
    // keys — compare it with the one they see in Encryption → Your safety code.
    id: 'safetyCodes',
    icon: 'shield',
    section: 'primary',
    visible: (ctx) => !!ctx.room?.e2e && !!ctx.room?.sync?.instanceId,
    label: (ctx) => ctx.t('room.actions.safetyCodes', 'Safety codes'),
    run: async (ctx) => {
      /* eslint-disable global-require */
      const E = require('../../services/e2e/e2e');
      const { safetyLines } = require('../../services/e2e/safetyLines');
      const ConfirmDialogService = require('../../components/ui/ConfirmDialogService').default;
      /* eslint-enable global-require */
      const { instanceId, roomId } = ctx.room.sync;
      await E.prepareRoom(instanceId, roomId).catch(() => false);
      const st = store.getState();
      const me = (st.instances?.list || []).find(x => x.id === instanceId)?.accountId || null;
      const lines = safetyLines(E.memberCodes(instanceId, roomId), { me, people: [...(ctx.room.participants || []), ...(st.contacts?.contacts || [])], t: ctx.t });
      ConfirmDialogService.show({
        title: ctx.t('room.actions.safetyCodes', 'Safety codes'),
        message: lines.length
          ? `${lines.join('\n')}\n\n${ctx.t('e2e.safetyCompare', 'Ask each person to read the code in their Settings → Encryption → Your safety code. The same code: their real keys. Different: their keys were replaced — do not share secrets here.')}`
          : ctx.t('e2e.safetyNone', 'Open the room once (and set up encryption) to see the codes.'),
        confirmLabel: lines.length ? ctx.t('common.copy', 'Copy') : ctx.t('common.ok', 'OK'),
        cancelLabel: ctx.t('common.close', 'Close'),
        onConfirm: () => { if (lines.length) require('expo-clipboard').setStringAsync(lines.join('\n')).catch(() => {}); },   // eslint-disable-line global-require
      });
    },
  },
  {
    id: 'rename',
    icon: 'edit-2',
    section: 'primary',
    label: (ctx) => ctx.t('room.actions.rename', 'Rename room'),
    run: (ctx) => ctx.ui.openRename(),
  },
  {
    id: 'language',
    icon: 'globe',
    section: 'primary',
    visible: (ctx) => !ctx.isAssistantRoom,
    label: (ctx) => ctx.t('room.actions.languages', 'Languages'),
    run: (ctx) => ctx.ui.openLangPicker(),
  },

  // Round 74: assistants that act on their own here — checks on a schedule, on the room's host.
  {
    id: 'goals',
    icon: 'target',
    section: 'primary',
    // Round 122: every room with an assistant — a room on no host keeps its goals on this device.
    // Round 131: and every room on a host — its assistants live there (a synced room on another device
    // can have none of its own listed; "Goals" was missing on the desktop for a room with goals).
    visible: (ctx) => (ctx.room?.assistantIds || []).length > 0 || !!ctx.room?.assistantId || !!ctx.room?.sync?.instanceId,
    label: (ctx) => ctx.t('room.actions.goals', 'Goals — let an assistant act on its own'),
    run: (ctx) => { ctx.ui.close?.(); ctx.navigation.navigate('Goals', { roomId: ctx.roomId }); },
  },
  // Keep this room in step with a linked Vexyline server (services/server/roomSync).
  {
    id: 'sync',
    icon: 'refresh-cw',
    section: 'primary',
    // A server's room IS the server's: it cannot stop being synced (round 45 M4).
    visible: (ctx) => !ctx.room?.serverId && !ctx.room?.sync?.serverId && (!!ctx.room?.sync || linkedServers().length > 0),
    label: (ctx) => (ctx.room?.sync
      ? ctx.t('room.actions.syncOn', 'Synced with {{name}} — stop', { name: serverName(ctx.room.sync.instanceId) })
      : ctx.t('room.actions.syncOff', 'Keep in sync…')),
    run: (ctx) => {
      const sync = require('../../services/server/roomSync');   // eslint-disable-line global-require
      const { notify } = require('../../ui/notifyStore');   // eslint-disable-line global-require
      const { serverText } = require('../../services/server/protocol');   // eslint-disable-line global-require
      if (ctx.room?.sync) {
        sync.disableSync(ctx.roomId);
        notify({ kind: 'info', icon: 'pause', text: ctx.t('room.actions.syncStopped', 'Not synced any more (the server keeps its copy)') });
        return;
      }
      const target = linkedServers()[0];
      notify({ kind: 'info', icon: 'refresh-cw', text: ctx.t('room.actions.syncStarting', 'Syncing with {{name}}…', { name: target.name }) });
      sync.enableSync(ctx.roomId, target.id)
        .then(r => notify({ kind: 'ok', icon: 'check', text: ctx.t('room.actions.syncDone', 'In sync with {{name}} — {{n}} message(s) sent', { name: target.name, n: r.uploaded }) }))
        .catch(e => notify({ kind: 'error', icon: 'alert-triangle', text: ctx.t('room.actions.syncFailed', 'Could not sync this room'), detail: serverText(e) }));
    },
  },

  // ── Invite group — this is the one that will grow ──────────────────────
  {
    id: 'invite',
    icon: 'user-plus',
    section: 'invite',
    // Always: a room with an assistant can take more assistants (and was
    // hiding the whole menu, so "Add an assistant" vanished there).
    label: (ctx) => ctx.t('room.actions.invite', 'Invite'),
    children: () => [
      {
        // Round 96: the room's CODE on its host — anyone with it joins from Rooms → + → Join with code
        // (the old link carried a code nothing could use). Your own room kept on a host.
        id: 'invite.share',
        icon: 'hash',
        visible: (ctx) => !ctx.isAssistantRoom && !!ctx.room?.sync && !ctx.room?.serverId && !ctx.room?.sync?.serverId && !ctx.room?.guestOf,
        label: (ctx) => ctx.t('room.actions.roomCode', 'Room code'),
        run: async (ctx) => {
          // eslint-disable-next-line global-require
          const { connectionOf } = require('../../services/server/instances');
          // eslint-disable-next-line global-require
          const { notify } = require('../../ui/notifyStore');
          // eslint-disable-next-line global-require
          const { serverText } = require('../../services/server/protocol');
          const c = connectionOf(ctx.room.sync.instanceId);
          if (!c) { notify({ kind: 'error', icon: 'wifi-off', text: ctx.t('room.actions.codeOffline', 'Not connected to this room\'s host right now.') }); return; }
          try {
            const { code } = await c.request('room.code', { room: ctx.room.sync.roomId });
            ctx.ui.share(ctx.t('room.actions.codeShare', 'Join my room on Vexyline with the code {{code}} (Rooms → + → Join with code).', { code }));
          } catch (e) { notify({ kind: 'error', icon: 'alert-triangle', text: serverText(e) }); }
        },
      },
      {
        id: 'invite.contact',
        icon: 'users',
        // Your own rooms (round 45 M3): a server's rooms get people through the
        // server; a room you were invited into is its owner's to share.
        visible: (ctx) => !ctx.room?.serverId && !ctx.room?.sync?.serverId && !ctx.room?.guestOf,
        label: (ctx) => ctx.t('room.actions.inviteContact', 'Invite from contacts'),
        // A second page of this sheet: people you share a server with on the room's host.
        page: 'people',
        run: () => {},
      },
      {
        id: 'invite.assistant',
        icon: 'zap',
        label: (ctx) => ctx.t('room.actions.addAssistant', 'Add an assistant'),
        // A second page of THIS sheet (RoomActionsSheet 'assistants'): pick,
        // then ✓. No second sheet racing the first.
        page: 'assistants',
        run: () => {},
      },
    ],
  },

  {
    id: 'selectAll',
    icon: 'check-square',
    label: (ctx) => ctx.t('room.actions.selectAll', 'Select all messages'),
    // Selection mode with every message selected: copy, forward or delete them.
    run: (ctx) => ctx.selectAllMessages(),
  },

  {
    id: 'clear',
    icon: 'x-circle',
    section: 'danger',
    label: (ctx) => ctx.t('room.actions.clear', 'Clear messages'),
    run: (ctx) => ctx.ui.confirm({
      title: ctx.t('room.actions.clearTitle', 'Clear all messages?'),
      message: ctx.t('room.actions.clearBody', 'The room stays, the messages go.'),
      confirmLabel: ctx.t('common.clear', 'Clear'),
      destructive: true,
      onConfirm: () => ctx.clearMessages(),
    }),
  },
  {
    id: 'delete',
    icon: 'trash-2',
    section: 'danger',
    danger: true,
    // A server's room: only for those who may manage rooms — and then it goes for EVERYONE (round 38 B9).
    visible: (ctx) => !ctx.room?.guestOf && (!ctx.room?.serverId || mayManageServerRoom(ctx.room)),
    label: (ctx) => (ctx.room?.serverId ? ctx.t('room.actions.deleteForAll', 'Delete room for everyone') : ctx.t('room.actions.delete', 'Delete room')),
    run: (ctx) => ctx.ui.confirm({
      title: ctx.t('room.actions.deleteTitle', 'Delete room?'),
      message: ctx.room?.serverId ? ctx.t('room.actions.deleteServerBody', 'It is deleted in the server, for every member. This cannot be undone.') : ctx.t('room.actions.deleteBody', 'This cannot be undone.'),
      confirmLabel: ctx.t('common.delete', 'Delete'),
      destructive: true,
      onConfirm: () => ctx.deleteRoom(),
    }),
  },
  {
    // Someone's room you were invited into (round 45 M3): leave it — it stays theirs.
    id: 'leaveGuest',
    icon: 'log-out',
    section: 'danger',
    danger: true,
    visible: (ctx) => !!ctx.room?.guestOf,
    label: (ctx) => ctx.t('room.actions.leaveRoom', 'Leave this room'),
    run: (ctx) => ctx.ui.confirm({
      title: ctx.t('room.actions.leaveTitle', 'Leave this room?'),
      message: ctx.t('room.actions.leaveBody', 'It goes from your rooms; its owner can invite you again.'),
      confirmLabel: ctx.t('room.actions.leave', 'Leave'),
      destructive: true,
      onConfirm: () => {
        const { notify } = require('../../ui/notifyStore');   // eslint-disable-line global-require
        const { serverText } = require('../../services/server/protocol');   // eslint-disable-line global-require
        require('../../services/server/roomSync').leaveRoom(ctx.room.id)   // eslint-disable-line global-require
          .then(() => ctx.deleteRoom())
          .catch(e => notify({ kind: 'error', icon: 'alert-triangle', text: ctx.t('room.actions.leaveFailed', 'Could not leave the room'), detail: serverText(e) }));
      },
    }),
  },
];

/** May this phone's account manage the rooms of the room's server? */
export function mayManageServerRoom(room) {
  const sv = (store.getState().contacts?.servers || []).find(x => x.id === room?.serverId);
  return !!sv && (sv.isOwner || (sv.perms || []).includes('ADMINISTRATOR') || (sv.perms || []).includes('MANAGE_ROOMS'));
}

export function resolveRoomActions(ctx, list = ROOM_ACTIONS) {
  return list
    .filter(a => (a.visible ? a.visible(ctx) : true))
    .map(a => ({
      ...a,
      resolvedLabel: typeof a.label === 'function' ? a.label(ctx) : a.label,
      resolvedChildren: a.children ? resolveRoomActions(ctx, a.children(ctx)) : null,
    }));
}

/**
 * Message-level actions — used by the long-press / tap context menu.
 * Same idea: one array to extend.
 */
/** A message that is only a voice recording with a transcript → that recording. */
const voiceAudio = (m) => {
  // eslint-disable-next-line global-require
  try { return require('../../services/speech/transcribeAudio').voiceAudioOf(m); } catch { return null; }
};
const voiceOnly = (m) => {
  // eslint-disable-next-line global-require
  try { return require('../../services/speech/transcribeAudio').transcribedAudioOf(m); } catch { return null; }
};

export const MESSAGE_ACTIONS = [
  {
    id: 'info',
    icon: 'info',
    label: (ctx) => (ctx.message.role === 'assistant'
      ? ctx.t('room.message.howGenerated', 'Generation info')
      : ctx.t('room.message.info', 'Message info')),
    // A reply still streaming has no snapshot yet.
    visible: (ctx) => !(ctx.message.role === 'assistant' && ctx.message.isTranslating),
    run: (ctx) => ctx.info(ctx.message),
  },
  {
    id: 'speak',
    icon: 'volume-2',
    // Not while the reply is still being written: there is nothing final to speak.
    visible: (ctx) => !(ctx.message.role === 'assistant' && (ctx.message.isTranslating || ctx.message.activity || ctx.message.writing)),
    label: (ctx) => ctx.hasAudio
      ? ctx.t('room.message.play', 'Play audio')
      : ctx.t('room.message.speak', 'Speak'),
    run: (ctx) => ctx.speak(ctx.message),
  },
  {
    id: 'copy',
    icon: 'copy',
    label: (ctx) => ctx.t('room.message.copy', 'Copy text'),
    run: (ctx) => ctx.copy(ctx.message),
  },
  {
    id: 'edit',
    icon: 'edit-3',
    visible: (ctx) => ctx.message.isOwn && ctx.message.role !== 'assistant',
    label: (ctx) => ctx.t('room.message.edit', 'Edit'),
    run: (ctx) => ctx.edit(ctx.message),
  },
  {
    id: 'translate',
    icon: 'globe',
    label: (ctx) => ctx.t('room.message.translate', 'Translate…'),
    // Any message with words can be translated into any language, including your own, including one
    // already translated once. A voice message (round 83): its TRANSCRIPT — offered only once it has one.
    visible: (ctx) => !!String(ctx.message.originalText || '').trim() || !!voiceOnly(ctx.message),
    run: (ctx) => ctx.openTranslatePicker(String(ctx.message.originalText || '').trim() ? ctx.message : { ...ctx.message, voiceTranslate: true }),
  },
  {
    // A voice message (round 85, asked for): its text — or a new one when it already has it (another
    // model, a better take). The bubble shows it when it comes.
    id: 'transcribe',
    icon: 'type',
    visible: (ctx) => !!voiceAudio(ctx.message),
    label: (ctx) => (voiceOnly(ctx.message) ? ctx.t('room.message.transcribeAgain', 'Transcribe again') : ctx.t('room.message.transcribe', 'Transcribe')),
    run: (ctx) => {
      // eslint-disable-next-line global-require
      const T = require('../../services/speech/transcribeAudio');
      // eslint-disable-next-line global-require
      const { notify } = require('../../ui/notifyStore');
      const a = voiceAudio(ctx.message);
      notify({ kind: 'info', icon: 'type', text: ctx.t('room.transcribe.working', 'Writing it down…') });
      (voiceOnly(ctx.message) ? T.transcribeAgain(a) : T.transcribeAudio(a))
        .then(() => T.setShownTranslation(a, 'orig'))
        .catch((e) => notify({ kind: 'error', icon: 'mic-off', text: e?.code === 'noProvider'
          ? ctx.t('room.transcribe.noProvider', 'Nothing here turns speech into text yet — sign in to Vexyline Cloud or set Speech to text in Routing')
          : ctx.t('room.transcribe.failed', 'Could not transcribe it — try again') }));
    },
  },
  {
    id: 'retranslate',
    icon: 'refresh-cw',
    label: (ctx) => ctx.t('room.message.retranslate', 'Translate again'),
    // A bad MLKit result should be re-runnable against a better tier.
    visible: (ctx) => !!Object.keys(ctx.message.translations || {}).length,
    run: (ctx) => ctx.retranslate(ctx.message),
  },
  {
    // Report (round 62): ONLY in a room on Vexyline Cloud — someone else's message or an assistant's
    // reply there. A room on this phone, or on a host someone runs themselves, has no Report.
    id: 'report',
    icon: 'flag',
    label: (ctx) => ctx.t('room.message.report', 'Report'),
    visible: (ctx) => (ctx.message.role === 'assistant' || !ctx.message.isOwn) && canReport({ roomId: ctx.roomId || ctx.message.roomId || null }),
    run: (ctx) => openReport({
      kind: 'message', target: ctx.message.clientMessageId || ctx.message.id, roomId: ctx.roomId || ctx.message.roomId || null,
      title: ctx.message.displayName || null,
    }),
  },
  {
    id: 'select',
    icon: 'check-square',
    label: (ctx) => ctx.t('room.message.select', 'Select'),
    run: (ctx) => ctx.select(ctx.message),
  },
  {
    id: 'delete',
    icon: 'trash-2',
    destructive: true,
    color: null, // filled from theme at render time
    label: (ctx) => ctx.t('room.message.delete', 'Delete'),
    run: (ctx) => ctx.remove(ctx.message),
  },
];

export function resolveMessageActions(ctx) {
  return MESSAGE_ACTIONS
    .filter(a => (a.visible ? a.visible(ctx) : true))
    .map(a => ({ ...a, label: typeof a.label === 'function' ? a.label(ctx) : a.label }));
}

/**
 * Actions for the pending (unsent) utterance. A separate set because almost
 * none of MESSAGE_ACTIONS applies to something that isn't a message yet —
 * you can't translate, select or delete what was never sent.
 */
export const PENDING_ACTIONS = [
  { id: 'post',    icon: 'send',
    label: (c) => c.t('room.pending.post', 'Send'),          run: (c) => c.post() },
  { id: 'edit',    icon: 'edit-3',
    label: (c) => c.t('room.pending.edit', 'Edit text'),      run: (c) => c.edit() },
  { id: 'improve', icon: 'zap',
    label: (c) => c.t('room.pending.improve', 'Improve with AI'), run: (c) => c.improve() },
  { id: 'retry',   icon: 'mic',
    label: (c) => c.t('room.pending.retry', 'Record again'),  run: (c) => c.retry() },
  { id: 'discard', icon: 'trash-2', destructive: true,
    label: (c) => c.t('room.pending.discard', 'Discard'),     run: (c) => c.discard() },
];

export function resolvePendingActions(ctx) {
  return PENDING_ACTIONS
    .filter(a => (a.visible ? a.visible(ctx) : true))
    .map(a => ({ ...a, label: typeof a.label === 'function' ? a.label(ctx) : a.label }));
}
