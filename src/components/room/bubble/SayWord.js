/**
 * {{word|/IPA/|lang}} in a message (skill "pronunciation"): a soft highlight
 * with ♪. STATELESS — tapping only opens/updates the floating panel
 * (components/speech/SayPanel), so the message never re-renders or moves.
 */
import { t as tx } from '../../../i18n';
import React, { memo } from 'react';
import { Text } from 'react-native';
import { showSay } from '../../../services/speech/sayPanel';

export const SAY = /\{\{([^{}|\n]{1,60})\|([^{}|\n]{1,80})(?:\|([a-z]{2}(?:-[A-Za-z]{2})?))?\}\}/g;

export const SayWord = memo(function SayWord({ word, ipa, lang, theme, style }) {
  const c = theme.colors;
  return (
    <Text
      onPress={() => showSay({ word, ipa, lang })}
      suppressHighlighting
      style={[style, { backgroundColor: `${c.accent}22`, color: c.textPrimary, fontWeight: '600' }]}
      accessibilityRole="button" accessibilityHint={tx('room.ui.sayWord.hearItAndSeeHow', 'Hear it and see how it\'s pronounced')}
    >
      {word}<Text style={{ fontSize: 11, color: c.accent }}> ♪</Text>
    </Text>
  );
});
