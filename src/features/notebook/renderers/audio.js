/**
 * Audio body = transcript only.
 *
 * The transport lives in InlineAudioPlayer, docked under the screen header,
 * because it must not scroll away while you're reading along. When cues
 * exist, the player renders the following transcript itself and this body is
 * empty — otherwise we show the flat text.
 */
import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { bodyStyles } from './styles';
import { Prose } from './prose';

export const normalize = (artifact) => {
  const text = typeof artifact.content === 'string' ? artifact.content : '';
  const cues = Array.isArray(artifact.cues) ? artifact.cues : null;
  return {
    text,
    cues,
    uri: artifact.uri || null,
    // The player takes over the docked slot; never "empty" just because
    // there's no transcript — there's still audio to play.
    isEmpty: false,
    // Told to the screen so it knows to dock a player.
    wantsPlayer: !!artifact.uri,
  };
};

export const Body = memo(function AudioBody({ data, theme, tr }) {
  const s = bodyStyles(theme);
  // Cues present → the docked player already shows the following transcript.
  if (data.cues?.length) return null;
  if (!data.text) {
    return (
      <View style={s.block}>
        <Text style={s.empty}>{tr('notebook.noTranscript', "No transcript for this recording.")}</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Text style={[s.sectionLabel, { paddingHorizontal: 20 }]}>
        {tr('notebook.transcriptLabel', "Transcript")}
      </Text>
      <Prose text={data.text} theme={theme} />
    </View>
  );
});

export const toPlainText = (data) => data.text || '';
