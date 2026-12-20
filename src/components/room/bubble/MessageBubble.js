import { t as tx } from '../../../i18n';
import { artifactIndex } from '../../../store/selectors/artifactIndex';
import React, { useRef, useEffect, useCallback, useMemo, useState, memo } from 'react';
import { View, Text, Pressable, Animated, ActivityIndicator, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useT } from '../../../i18n/useT';
import { useMessageViews } from './useMessageViews';
import { SelectionRowHit, useSelectedStyle } from './SelectionChrome';
import { useSelectionActive } from '../../../features/room/selectionStore';
import MessageContent, { canTrail } from './MessageContent';
import InkReveal, { inkable } from './InkReveal';
import ThinkingEdge from './ThinkingEdge';
import SpokenText from './SpokenText';
import { useSyncMark, retrySend } from '../../../features/room/syncMark';
import BubbleFoot, { footTrail } from './BubbleFoot';
import AudioRow from './AudioRow';
import NotedChip from './NotedChip';
import StepsRow from './StepsRow';
import AttachmentThumbs from './AttachmentThumbs';
import FileLinks from './FileLinks';
import AudioFiles from './AudioFiles';
import ApprovalCard from './ApprovalCard';
import { useHighlighted } from '../../../features/room/highlight';
import ArtifactLink from './ArtifactLink';
import ImageGallery from './ImageGallery';
import { openOver } from '../../../features/jobs/openJob';
import { useSelector, shallowEqual } from 'react-redux';
import FastImage from '../../ui/FastImage';
import { useNavigation } from '@react-navigation/native';

/** The assistant's OWN avatar (photo, or the icon picked for it) — it showed a generic chip icon. */
const PersonaAvatar = React.memo(function PersonaAvatar({ assistantId, color, style }) {
  const a = useSelector(st => (assistantId ? st.contacts.contacts.find(c => c.id === assistantId) : null));
  const bg = color || a?.avatarColor;
  return (
    <View style={[style, { backgroundColor: a?.avatarUri ? 'transparent' : bg, overflow: 'hidden' }]}>
      {a?.avatarUri
        ? <FastImage source={{ uri: a.avatarUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        : <Feather name={a?.avatarIcon || 'zap'} size={11} color="#fff" />}
    </View>
  );
});

const NO_ARTIFACTS = [];
/**
 * Only THIS reply's entries (round 53): the whole Library array re-rendered every reply with
 * entries on any Library change — each picture an assistant saved re-drew them all.
 */
const pickEntries = (ids) => (st) => {
  if (!ids.length) return NO_ARTIFACTS;
  const index = artifactIndex(st.notebook.artifacts);
  return ids.map(id => index.get(id) || null);
};
// Only a reply that just came can still be waiting for its entry (round 60): an older one whose
// entry is missing had it removed — "Document deleted", not "Arriving…".
const isFresh = (m) => { const at = Date.parse(m?.createdAt || ''); return !!at && Date.now() - at < 120000; };
/** A reply's entries: its images together as a gallery, the rest as cards. */
const ReplyEntries = React.memo(function ReplyEntries({ ids, theme, t, color, fresh = false }) {
  const select = React.useMemo(() => pickEntries(ids), [ids.join('|')]);   // eslint-disable-line react-hooks/exhaustive-deps
  const found = useSelector(select, shallowEqual);
  const navigation = useNavigation();
  if (!ids.length) return null;
  const images = found.filter(a => (a?.type === 'image' || a?.type === 'video') && a.uri);
  const rest = ids.filter(id => !images.some(im => im.id === id));
  return (
    <>
      {images.length > 0 && (
        <ImageGallery images={images} theme={theme} onOpenEntry={id => openOver(navigation, 'Artifact', { artifactId: id })} />
      )}
      {rest.map(id => <ArtifactLink key={id} artifactId={id} theme={theme} t={t} color={color} inBubble fresh={fresh} />)}
    </>
  );
});
import { stylesFor } from './styles';
import { hexToRgba } from '../../../utils/colors';
import { WEB, textSelected, pressedWithMouse } from '../../../ui/webSelection';

import { useReduceMotion } from '../../../ui/motion';
import { colorOfId } from '../../../utils/idColor';
/**
 * Layout only. Selection lives in SelectionChrome, the view list in
 * useMessageViews, formatting in MessageContent.
 *
 * Two things keep scrolling cheap:
 *   - a cell that predates this mount renders as a plain View.
 *   - the handlers read the message through a ref, so their identity is
 *     stable for the cell's life.
 *
 * While this message is the current track, its text is rendered by
 * SpokenText (word highlighting, spoken language, no markdown) instead of
 * MessageContent.
 */
function MessageBubble({
  message, isOwn, theme, myLang,
  isCurrentAudio = false, isAudioPlaying = false, assistantColor,
  onPress, onLongPress, onPlayAudio, onCancelAudio, onViewLangChange, onRetryTranslation, onAvatar,
  group = 'single',   // 'single' | 'first' | 'middle' | 'last' — runs of one sender (round 39 R2)
}) {
  const t = useT();
  const s = stylesFor(theme);
  const { views, active, hasAlt, cycle } = useMessageViews(message, myLang, onViewLangChange);
  const selectedStyle = useSelectedStyle(message.id, theme);
  // Jumped to from elsewhere (Message info → Go to message): a brief glow.
  const highlighted = useHighlighted(message.id);
  // While NOT selecting messages, the bubble leaves long-press to the text,
  // so the system selection handles ("copy part of a message") appear.
  useSelectionActive();   // re-rendered when selecting starts or ends

  const fresh = useRef(Date.now() - new Date(message.createdAt || 0).getTime() < 2000).current;
  const fade  = useRef(new Animated.Value(fresh ? 0 : 1)).current;
  const slide = useRef(new Animated.Value(fresh ? (isOwn ? 16 : -16) : 0)).current;

  useEffect(() => {
    if (!fresh) return;
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.spring(slide, { toValue: 0, stiffness: 220, damping: 24, mass: 0.7, useNativeDriver: true }),
    ]).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const msgRef = useRef(message);
  msgRef.current = message;

  // Round 125 (web, desktop app): a release that leaves text selected is not a tap, and the mouse does
  // not long-press — dragging over a message to copy it opened its menu.
  const handlePress     = useCallback((e) => { if (textSelected()) return; onPress?.(msgRef.current, e); }, [onPress]);
  const handleLongPress = useCallback((e) => { if (textSelected() || pressedWithMouse()) return; onLongPress?.(msgRef.current, e); }, [onLongPress]);
  // A right click does what holding does on a phone — unless text is selected: then the browser's own
  // menu (Copy) opens.
  const onContextMenu = useCallback((e) => { if (textSelected()) return; e?.preventDefault?.(); onLongPress?.(msgRef.current, e); }, [onLongPress]);
  const webMenu = WEB && onLongPress ? { onContextMenu } : null;
  // Always ours now: long-press opens the "Select text" sheet (or toggles
  // the message while selecting several).
  const longPressProp = handleLongPress;
  const handlePlay      = useCallback(() => onPlayAudio?.(msgRef.current), [onPlayAudio]);
  // The avatar → that person's (or assistant's) profile sheet (round 38 U3).
  const handleAvatar    = useCallback(() => onAvatar?.(msgRef.current), [onAvatar]);
  const handleCancel    = useCallback(() => onCancelAudio?.(msgRef.current), [onCancelAudio]);

  const isLLM = message.role === 'assistant';
  const Wrap = fresh ? Animated.View : View;

  // Live assistant color wins; the one stored on the message is the fallback.
  const personaColor = isLLM ? (assistantColor ?? message.avatarColor) : undefined;

  // ── Assistant ───────────────────────────────────────────────────────────
  const llmBubbleStyle = useMemo(
    () => [
      s.llmBubble,
      personaColor && {
        borderLeftColor: personaColor,
        backgroundColor: hexToRgba(personaColor, 10),
      },
      selectedStyle,
    ],
    [s, personaColor, selectedStyle],
  );
  const llmPressable = useCallback(
    ({ pressed }) => (pressed ? [llmBubbleStyle, { opacity: 0.92 }] : llmBubbleStyle),
    [llmBubbleStyle],
  );

  if (isLLM) {
    // The time on the last text line when the text is the last thing in the
    // bubble (round 39 R3/R5); else on its own line at the bottom-right.
    const failed = message.status === 'warning' || message.status === 'error' || message.failed;
    const busy = !!message.isTranslating || !!message.isStreaming || !!message.activity;
    const tailAfterText = !!message.attachments?.length || !!message.approval || !!message.artifactId || !!message.artifactIds?.length
      || !!message.stopped || !!message.notice;
    const trailOn = !busy && !isCurrentAudio && !tailAfterText && !message.forwarded && !!active.text?.trim() && canTrail(active.text);
    const trail = trailOn ? footTrail({ createdAt: message.createdAt, active, editedAt: message.editedAt, viewCount: views.length, spoken: !!message.transcript }) : null;
    // A forwarded entry is its card — no message text.
    // An approval card says it all in its head (round 56): no line of text above it.
    const body = active.text?.trim() && !message.forwarded && !message.approval
      ? <MessageContent text={active.text} role={message.role} theme={theme} style={s.llmText} trail={trail} />
      : message.forwarded ? <ForwardedLabel theme={theme} /> : null;
    // Posted here from another room by the assistant (round 55): where it came from.
    const content = message.postedFrom ? <>{<PostedFromLabel theme={theme} from={message.postedFrom} />}{body}</> : body;

    return (
      <Wrap style={[fresh ? [s.llmWrap, { opacity: fade }] : s.llmWrap,
        highlighted && { backgroundColor: `${theme.colors.accent}26`, borderRadius: 14 }]}>
        <Pressable
          onPress={handlePress}
          onLongPress={longPressProp}
          delayLongPress={280}
          {...webMenu}
          style={llmPressable}
        >
          {/* Round 139: a glint runs down its edge while it works. */}
          <ThinkingEdge on={!!message.isStreaming || !!message.activity} />
          <View style={s.llmHeader}>
            {/* The name takes the room the header leaves (round 82): only allowed to shrink, it was
                squeezed to nothing — assistants' names disappeared from their replies (as the rooms'
                titles did). */}
            <Pressable onPress={onAvatar ? handleAvatar : undefined} disabled={!onAvatar} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}
              accessibilityRole={onAvatar ? 'button' : undefined}>
              <PersonaAvatar assistantId={message.assistantId || message.userId} color={personaColor} style={s.personaAvatar} />
              <Text style={[s.personaName, { flexShrink: 1 }, personaColor && { color: personaColor }]} numberOfLines={1}>
                {message.displayName || t('room.assistant', 'Assistant')}
              </Text>
            </Pressable>
            {message.ephemeral && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto', flexShrink: 0 }}>
                <Feather name="eye-off" size={11} color={theme.colors.textGhost} />
                <Text style={[s.translating, { fontSize: 10.5 }]}>{t('room.spirit.onlyYou', 'only you')}</Text>
              </View>
            )}
          </View>
          {/* Inside the bubble's top-right corner (round 39 R1). */}
          {failed && (
            <Feather
              name={message.status === 'warning' ? 'alert-triangle' : 'alert-octagon'}
              size={13}
              color={message.status === 'warning' ? (theme.colors.warning || '#E0A100') : theme.colors.danger}
              style={s.failIcon}
              accessibilityLabel={message.status === 'warning' ? t('room.warning', 'Warning') : t('room.error', 'Error')}
            />
          )}

          {/* Steps FIRST (round 41 R5): what it did and said on the way, in
              order — its words between the steps as text — then the answer. */}
          {!!message.steps?.length && (
            <StepsRow messageId={message.id} steps={message.steps} working={!!message.activity || message.isTranslating}
              color={personaColor} theme={theme} t={t} textStyle={s.llmText} />
          )}

          {isCurrentAudio ? (
            <SpokenText
              style={s.llmText}
              accent={personaColor ?? theme.colors.llm}
              dimColor={theme.colors.textSecondary}
              fallback={content}
            />
          ) : content}

          {message.isTranslating && !message.steps?.length && (
            <View style={s.thinkingRow}>
              <ActivityIndicator size="small" color={personaColor ?? theme.colors.llm} />
              <Text style={[s.translating, s.activityTxt]}>
                {message.activity || t('room.session.thinking', 'Thinking…')}
              </Text>
            </View>
          )}
          {!!message.attachments?.length && (
            <AttachmentThumbs attachments={message.attachments} onLongPress={longPressProp} roomId={message.roomId} messageId={message.id} />
          )}
          {/* Audio files sent with the message: play here, seek on the wave. */}
          {!!message.attachments?.some?.(a => a?.type === 'audio' && a.uri) && (
            <AudioFiles files={message.attachments.filter(a => a?.type === 'audio' && a.uri)} onLongPress={longPressProp} color={personaColor} />
          )}
          {/* Files an assistant made (a .zip, a Word file…): linked, not entries. */}
          {!!message.attachments?.some?.(a => a?.type === 'file') && (
            <FileLinks files={message.attachments.filter(a => a?.type === 'file')} onLongPress={longPressProp} color={personaColor} />
          )}
          {!!message.approval && <ApprovalCard approval={message.approval} theme={theme} />}
          {/* The entry a message carries (forwarded, or written by the reply) sits
              INSIDE the bubble: outside it, a forwarded message was a tiny
              "Forwarded" bubble with a detached card hanging below. */}
          {/* Images on a reply: a gallery (swipe in the viewer); other entries: cards. */}
          <ReplyEntries fresh={isFresh(message)} ids={message.artifactIds?.length ? message.artifactIds : message.artifactId ? [message.artifactId] : []}
            theme={theme} t={t} color={personaColor} />

          {/* No steps: the single activity line. */}
          {!message.steps?.length && !message.isTranslating && !!message.activity && (
            <View style={s.thinkingRow}>
              <ActivityIndicator size="small" color={personaColor ?? theme.colors.llm} />
              <Text style={[s.translating, s.activityTxt]}>{message.activity}</Text>
            </View>
          )}
          {message.stopped && !message.isTranslating && (
            <Text style={s.translating}>{t('room.session.stopped', 'Stopped')}</Text>
          )}
          {!!message.notice && !message.isTranslating && (
            <Text style={[s.translating, {
              color: message.status === 'warning' ? (theme.colors.warning || '#E0A100') : theme.colors.danger,
            }]} numberOfLines={3}>
              {message.notice}
            </Text>
          )}
          {!busy && (
            <BubbleFoot
              createdAt={message.createdAt}
              active={active} viewCount={views.length}
              editedAt={message.editedAt} theme={theme} onCycle={hasAlt ? cycle : undefined}
              overlay={!!trail}
              spoken={!!message.transcript}
            />
          )}
        </Pressable>

        <AudioRow
          audio={message.audio} theme={theme}
          onPlay={handlePlay} onCancel={handleCancel}
          isCurrent={isCurrentAudio} isPlaying={isAudioPlaying}
        />

        {!message.isTranslating && (
          <NotedChip
            messageId={message.id}
            assistantId={message.assistantId || message.userId}
            theme={theme}
            t={t}
          />
        )}

        <SelectionRowHit theme={theme} onPress={handlePress} onLongPress={handleLongPress} />
      </Wrap>
    );
  }

  // ── Person ──────────────────────────────────────────────────────────────
  return <PersonBubble {...{
    message, isOwn, theme, s, t, fresh, fade, slide, Wrap, highlighted, longPressProp, group,
    active, views, hasAlt, cycle, selectedStyle,
    handlePress, handleLongPress, handlePlay, handleCancel, handleAvatar, onAvatar,
    isCurrentAudio, isAudioPlaying, onRetryTranslation, webMenu,
  }} />;
}

/** "↪ Forwarded" — shown instead of text on a forwarded entry. */
const PostedFromLabel = ({ theme, from }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: -6 }}>
    <Feather name="log-in" size={12} color={theme.colors.textGhost} />
    <Text style={{ fontSize: 12, fontStyle: 'italic', color: theme.colors.textGhost }} numberOfLines={1}>
      {tx('room.ui.messageBubble.postedFrom', 'Posted here from «{{room}}»', { room: from.title || tx('room.ui.messageBubble.anotherRoom', 'another room') })}
    </Text>
  </View>
);

const ForwardedLabel = ({ theme }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5}}>
    <Feather name="corner-up-right" size={12} color={theme.colors.textGhost} />
    <Text style={{ fontSize: 12, fontStyle: 'italic', color: theme.colors.textGhost }}>{tx('room.ui.messageBubble.forwarded', 'Forwarded')}</Text>
  </View>
);

function PersonBubble({
  message, isOwn, theme, s, t, fresh, fade, slide, Wrap, highlighted, longPressProp, group,
  active, views, hasAlt, cycle, selectedStyle,
  handlePress, handleLongPress, handlePlay, handleCancel, handleAvatar, onAvatar,
  isCurrentAudio, isAudioPlaying,
  onRetryTranslation, webMenu = null,
}) {
  const bubbleStyle = useMemo(() => [
    s.bubble,
    isOwn ? s.bubbleOwn : s.bubbleOther,
    message.isTranslating && s.bubbleTranslating,
    selectedStyle,
  ], [s, isOwn, message.isTranslating, selectedStyle]);

  const pressableStyle = useCallback(
    ({ pressed }) => (pressed ? [bubbleStyle, s.pressed] : bubbleStyle),
    [bubbleStyle, s],
  );

  // A run of one sender's messages: close together, one avatar at the bottom,
  // the name on top (round 39 R2/R4).
  const first = group === 'single' || group === 'first';
  const last = group === 'single' || group === 'last';
  const wrapStyle = useMemo(() => {
    const gap = { marginTop: first ? 6 : 1, marginBottom: last ? 6 : 1 };
    return fresh
      ? [s.wrap, gap, isOwn ? s.wrapOwn : s.wrapOther, { opacity: fade, transform: [{ translateX: slide }] }]
      : [s.wrap, gap, isOwn ? s.wrapOwn : s.wrapOther];
  }, [s, isOwn, fresh, fade, slide, first, last]);
  const text = !message.forwarded ? active.text?.trim() : '';
  const fits = useMemo(() => !!text && canTrail(text), [text]);
  // Round 139: a translation that just landed inks in (InkReveal) — once, short plain text, not with reduce motion.
  const reduceMotion = useReduceMotion();
  const was = useRef({ translating: !!message.isTranslating, text: active.text });
  const [ink, setInk] = useState(null);
  useEffect(() => {
    const before = was.current;
    was.current = { translating: !!message.isTranslating, text: active.text };
    if (before.translating && !message.isTranslating && active.text && active.text !== before.text && !reduceMotion && !isOwn && inkable(active.text)) setInk(active.text);
  }, [message.isTranslating, active.text, reduceMotion, isOwn]);
  const endInk = useCallback(() => setInk(null), []);
  // No text: the time joins the LAST thing in the bubble — an audio row, or a
  // deleted document's line (round 40 B2/B3) — instead of a line of its own.
  // Round 80: a voice message whose file is still on its way is shown too (it was an EMPTY bubble).
  const audios = useMemo(() => (message.attachments || []).filter(a => a?.type === 'audio' && (a.uri || a.voiceNote || a.blob?.hash)), [message.attachments]);
  const lastDoc = !text && !audios.length ? [...(message.attachments || [])].reverse().find(a => a?.type === 'artifact')?.artifactId || null : null;
  const lastDocGone = useSelector(st => !!lastDoc && !artifactIndex(st.notebook.artifacts).has(lastDoc));
  const tailKind = text ? (fits ? 'text' : null) : audios.length ? 'audio' : lastDocGone ? 'doc' : null;
  const trailOn = !!tailKind && !isCurrentAudio;
  // Not synced / sent / read (round 45 M7) — where read ticks go.
  const mark = useSyncMark(message, isOwn);
  const onRetry = useCallback(() => retrySend(message), [message]);
  const trail = trailOn ? footTrail({ createdAt: message.createdAt, active, editedAt: message.editedAt, viewCount: views.length, translating: !!message.isTranslating, marked: !!mark, spoken: !!message.transcript }) : null;

  // Round 149: someone without a colour of their own gets the one their id gives — the same as in the
  // room's people row and the server's members (it was a grey circle beside a coloured name up there).
  const personColor = message.avatarColor || (!isOwn && message.userId ? colorOfId(message.userId) : null);
  const avatarStyle = useMemo(() => (
    personColor ? [s.avatar, { backgroundColor: personColor }] : s.avatar
  ), [s, personColor]);

  const content = (
    <>
      {message.forwarded && <ForwardedLabel theme={theme} />}
      {!!message.attachments?.length && (
        <AttachmentThumbs attachments={message.attachments} onLongPress={longPressProp} trail={tailKind === 'doc' ? trail : null} roomId={message.roomId} messageId={message.id} />
      )}
      {!!audios.length && (
        <AudioFiles files={audios} onLongPress={longPressProp} roomId={message.roomId} sentAt={message.createdAt} trail={tailKind === 'audio' ? trail : null} author={isOwn ? tx('room.voiceNote.you', 'You') : message.displayName || null} messageId={message.id} />
      )}
      {!message.forwarded && !!active.text?.trim() && (ink && ink === active.text
        ? <InkReveal text={active.text} style={s.text} accent={theme.colors.accent} ghost={theme.colors.textGhost} onDone={endInk} trail={tailKind === 'text' ? trail : null} />
        : <MessageContent text={active.text} role={message.role} theme={theme} style={s.text} trail={tailKind === 'text' ? trail : null} />
      )}
    </>
  );

  return (
    <Wrap style={[wrapStyle, highlighted && { backgroundColor: `${theme.colors.accent}26`, borderRadius: 14 }]}>
      {!isOwn && (last ? (
        <Pressable onPress={onAvatar ? handleAvatar : undefined} disabled={!onAvatar} hitSlop={6} style={avatarStyle}
          accessibilityRole={onAvatar ? 'button' : undefined} accessibilityLabel={message.displayName || undefined}>
          {message.avatarUri
            ? <FastImage source={{ uri: message.avatarUri }} style={s.avatarImg} resizeMode="cover" />
            : <Text style={s.avatarText}>{(message.displayName || '?').charAt(0).toUpperCase()}</Text>}
        </Pressable>
      ) : <View style={s.avatarSpace} />)}

      <View style={[s.column, isOwn ? s.columnOwn : s.columnOther]}>
        {!isOwn && first && !!message.displayName && (
          <Pressable onPress={onAvatar ? handleAvatar : undefined} disabled={!onAvatar} hitSlop={4}>
            <Text style={[s.senderName, personColor && { color: personColor }]}>{message.displayName}</Text>
          </Pressable>
        )}

        <Pressable
          onPress={handlePress}
          onLongPress={longPressProp}
          delayLongPress={280}
          {...webMenu}
          style={pressableStyle}
        >
          {isCurrentAudio ? (
            <SpokenText
              style={s.text}
              // Own bubbles may sit on the accent color; highlight with text color there.
              accent={isOwn ? theme.colors.textPrimary : theme.colors.accent}
              fallback={content}
            />
          ) : content}

          {/* Translating shows HERE, where the language switcher appears once
              it's done: a globe and a small spinner, not a line of text. */}
          <BubbleFoot
            createdAt={message.createdAt}
            active={active} viewCount={views.length}
            editedAt={message.editedAt} theme={theme} onCycle={cycle}
            translating={!!message.isTranslating}
            overlay={!!trail}
            spoken={!!message.transcript}
            mark={mark}
            onRetry={mark === 'unsynced' ? onRetry : null}
          />
        </Pressable>

        {message.translationFailed && !hasAlt && !message.isTranslating && (
          // Its OWN action (it called the bubble's press handler, which opened
          // the message menu instead of retrying).
          <Pressable onPress={() => onRetryTranslation?.(message)} hitSlop={6} style={s.moreChip}
            accessibilityRole="button" accessibilityLabel={tx('room.ui.messageBubble.retryTranslation', 'Retry translation')}>
            <Feather name="alert-circle" size={11} color={theme.colors.warning} />
            <Text style={s.moreTxt}>
              {message.translationError
                ? tx('room.ui.messageBubble.translationerrorTapToRetry', '{{translationError}} — tap to retry', { translationError: message.translationError })
                : t('room.message.translateFailed', "Couldn't translate — tap to retry")}
            </Text>
          </Pressable>
        )}

        <AudioRow
          audio={message.audio} theme={theme}
          onPlay={handlePlay} onCancel={handleCancel}
          isCurrent={isCurrentAudio} isPlaying={isAudioPlaying}
        />

      </View>

      <SelectionRowHit theme={theme} onPress={handlePress} onLongPress={handleLongPress} />
    </Wrap>
  );
}

function areEqual(a, b) {
  const m1 = a.message, m2 = b.message;
  if (a.onAvatar !== b.onAvatar || a.group !== b.group) return false;
  return (
    (m1 === m2 ||
      (m1.id === m2.id &&
       m1.originalText === m2.originalText &&
       m1.sourceLang === m2.sourceLang &&
       m1.isTranslating === m2.isTranslating &&
       m1.translationFailed === m2.translationFailed &&
       m1.editedAt === m2.editedAt &&
       m1.translations === m2.translations &&
       m1.isStreaming === m2.isStreaming &&
       m1.stopped === m2.stopped &&
       m1.activity === m2.activity &&
       m1.status === m2.status &&
       m1.notice === m2.notice &&
       m1.failed === m2.failed &&
       m1.attachments === m2.attachments &&
       m1.steps === m2.steps &&
       m1.ephemeral === m2.ephemeral &&
       m1.approval === m2.approval &&
       m1.artifactId === m2.artifactId &&
       (m1.artifactIds?.length || 0) === (m2.artifactIds?.length || 0) &&
       m1.audio === m2.audio &&
       m1.avatarUri === m2.avatarUri &&
       m1.displayName === m2.displayName)
    ) &&
    a.isOwn === b.isOwn &&
    a.myLang === b.myLang &&
    a.theme === b.theme &&
    a.assistantColor === b.assistantColor &&
    a.isCurrentAudio === b.isCurrentAudio &&
    a.isAudioPlaying === b.isAudioPlaying &&
    a.onPress === b.onPress &&
    a.onLongPress === b.onLongPress &&
    a.onPlayAudio === b.onPlayAudio &&
    a.onCancelAudio === b.onCancelAudio &&
    a.onViewLangChange === b.onViewLangChange
  );
}

export default memo(MessageBubble, areEqual);
