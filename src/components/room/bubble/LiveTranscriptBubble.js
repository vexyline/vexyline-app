import React from 'react';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { useT } from '../../../i18n/useT';
import { useLiveTranscript } from '../../../features/room/liveTranscriptStore';
import { stylesFor } from './styles';

/**
 * The only component that re-renders while speech is in flight. It sits
 * outside the FlatList, so a partial arriving 3× a second costs one small
 * subtree, not a pass over every mounted cell.
 *
 * In 'pending' the utterance is finished but NOT sent: the user can post it,
 * edit it, hand it to the model to improve, re-record, or throw it away.
 */
export default function LiveTranscriptBubble({ theme, onOpenMenu }) {
  const { phase, text, translated } = useLiveTranscript();
  const s = stylesFor(theme);
  const t = useT();

  if (phase === 'idle') return null;
  const settled = phase === 'pending';
  // Round 138: finishing and sending keep what was said (and its translation) — they only add a line.
  const finishing = phase === 'finishing' || phase === 'sending';

  if (!text && !finishing && phase !== 'recording') return null;

  const body = (
    <View style={[s.liveBubble, {
      backgroundColor: theme.colors.userBubble,
      borderColor: settled ? theme.colors.accent + '66' : theme.colors.border,
      borderStyle: settled ? 'dashed' : 'solid',
    }]}>
    {(!finishing || !!text) && (<Text style={[
        { fontSize: theme.typography.sizeMd, lineHeight: 22, color: theme.colors.textPrimary },
        !settled && { opacity: 0.7 },
      ]}>
        {text || (phase === 'recording' ? t('room.session.listening', '…') : '')}
      </Text>)}

      {(phase === 'recording' || finishing) && !!translated && (
        <Text style={[s.livePreview, { color: theme.colors.accentDim }]}>{translated}</Text>
      )}

      {finishing && (
        <View style={s.thinkingRow}>
          <ActivityIndicator size="small" color={theme.colors.accent} />
          <Text style={[s.livePreview, { color: theme.colors.textGhost }]}>
            {phase === 'sending' ? t('room.session.sending', 'Sending…') : t('room.session.finishing', 'Finishing…')}
          </Text>
        </View>
      )}

      {settled && (
        <Text style={[s.livePreview, { color: theme.colors.textGhost }]}>
          {t('room.pending.hint', 'Tap for options')}
        </Text>
      )}
    </View>
  );

  return (
    <View style={s.liveWrap}>
      {settled
        ? <Pressable onPress={(e) => onOpenMenu?.(e)}>{body}</Pressable>
        : body}
    </View>
  );
}
