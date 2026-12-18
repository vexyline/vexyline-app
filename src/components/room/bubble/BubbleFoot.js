import { t as tx } from '../../../i18n';
import { formatTime } from '../../../utils/format';
import React, { memo } from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { stylesFor } from './styles';

/**
 * Time sent, language tag, edited marker, and the cycle badge. The badge is a nested
 * Pressable — in selection mode the row overlay sits above it, so cycling
 * can't fire while selecting.
 */
const timeOf = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  // Only the time (round 80): the day is on the list's day chips and the pinned one at the top.
  return formatTime(d);
};

/**
 * The colour of the invisible room kept for the time (round 41 R1). NOT
 * 'transparent': Fabric on Android reads a colour of 0 as "not set", so the
 * span took the text's own colour and the time showed twice (one white).
 * Alpha 1/255 is invisible and is a real colour.
 */
export const INVISIBLE = '#00000001';

/** The footer's words (also the invisible room kept for it on the last line — round 39 R3). */
export function footLabel({ createdAt, active = { original: true }, editedAt = null }) {
  const time = timeOf(createdAt);
  // No language flag (round 38 M4): the language shows only on a translation.
  return `${time}${!active.original && active.lang ? `${time ? ' · ' : ''}${active.lang}` : (time ? '' : '…')}${editedAt ? tx('room.ui.bubbleFoot.edited', ' · edited') : ''}${!active.original ? tx('room.ui.bubbleFoot.translated', ' · translated') : ''}`;
}

/** The invisible room for it: its label plus figure spaces for the icons after it. */
export function footTrail({ createdAt, active, editedAt, viewCount = 1, translating = false, marked = false, spoken = false }) {
  // No-break spaces inside (round 52): the time never splits across two lines — half of it alone on
  // the last line left the big gap and the pull-up never knew.
  // Round 138 ("the icon for transcriptions overlaps the text a bit and is not level with the time"):
  // the microphone's room is kept too.
  return `${spoken ? '\u2007\u2007' : ''}${footLabel({ createdAt, active, editedAt })}${marked ? '\u2007\u2007' : ''}${translating ? '\u2007\u2007\u2007\u2007\u2007' : ''}${viewCount > 1 ? `\u2007\u2007${viewCount > 2 ? '\u2007\u2007' : ''}` : ''}`.replace(/ /g, '\u00A0');
}

/**
 * Where your message is (rounds 45–46): on its way (a small spinner), did
 * not get there (a yellow cloud — tap to send again), on the host (✓), read
 * (✓✓). 2 pt lower than the text's top so it sits centred with the time.
 */
function Mark({ mark, theme, onRetry }) {
  if (!mark) return null;
  if (mark === 'sending') {
    return <ActivityIndicator size={10} color={theme.colors.textGhost} style={{ marginLeft: 2, transform: [{ scale: 0.7 }] }} accessibilityLabel={tx('room.ui.bubbleFoot.sending', 'Sending')} />;
  }
  if (mark === 'unsynced') {
    return (
      <Pressable onPress={onRetry} disabled={!onRetry} hitSlop={12} style={{ marginLeft: 2 }}
        accessibilityRole="button" accessibilityLabel={tx('room.ui.bubbleFoot.notSentRetry', 'Not sent — tap to send again')}>
        <Feather name="cloud-off" size={11} color={theme.colors.warning || '#E0A100'} />
      </Pressable>
    );
  }
  const c = mark === 'read' ? theme.colors.accent : theme.colors.textGhost;
  return (
    <View style={{ flexDirection: 'row', marginLeft: 2 }} accessibilityLabel={mark === 'read' ? tx('room.ui.bubbleFoot.read', 'Read') : tx('room.ui.bubbleFoot.sent', 'Sent')}>
      <Feather name="check" size={12} color={c} />
      {mark === 'read' && <Feather name="check" size={12} color={c} style={{ marginLeft: -7 }} />}
    </View>
  );
}

function BubbleFoot({ active, viewCount, editedAt, createdAt, theme, onCycle, translating = false, overlay = false, color = null, mark = null, onRetry = null, spoken = false }) {
  const s = stylesFor(theme);

  return (
    // overlay: drawn over the room kept on the last text line (bottom-right); else its own line, right-aligned.
    <View style={overlay ? s.footOverlay : s.footLine}>
      {/* Said in a call, written down (round 92): a small microphone; the message's info names the model. */}
      {spoken && <Feather name="mic" size={11} color={color || theme.colors.textGhost} style={{ marginRight: 3, lineHeight: 14, height: 14, textAlignVertical: 'center', includeFontPadding: false }} accessibilityLabel={tx('room.ui.bubbleFoot.spoken', 'Said in a call')} />}
      <Text style={[s.langTag, {
        color: color || (active.original ? theme.colors.textGhost : theme.colors.accentDim),
      }]}>
        {footLabel({ createdAt, active, editedAt })}
      </Text>
      <Mark mark={mark} theme={theme} onRetry={onRetry} />
      {translating && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 4 }} accessibilityLabel={tx('room.ui.bubbleFoot.translating', 'Translating')}>
          <Feather name="globe" size={11} color={theme.colors.textGhost} />
          <ActivityIndicator size={10} color={theme.colors.textGhost} style={{ transform: [{ scale: 0.6 }] }} />
        </View>
      )}

      {viewCount > 1 && (
        <Pressable onPress={onCycle} hitSlop={10} style={s.swapBtn}>
          <Feather
            name={active.original ? 'globe' : 'corner-up-left'}
            size={12}
            color={active.original ? theme.colors.textGhost : theme.colors.accentDim}
          />
          {viewCount > 2 && (
            <Text style={[s.swapCount, { color: theme.colors.textGhost }]}>{viewCount - 1}</Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

function areEqual(a, b) {
  return (
    a.active.lang === b.active.lang &&
    a.active.original === b.active.original &&
    a.viewCount === b.viewCount &&
    a.editedAt === b.editedAt &&
    a.createdAt === b.createdAt &&
    a.translating === b.translating &&
    a.theme === b.theme &&
    a.overlay === b.overlay &&
    a.color === b.color &&
    a.mark === b.mark &&
    a.onRetry === b.onRetry &&
    a.onCycle === b.onCycle
  );
}

export default memo(BubbleFoot, areEqual);
